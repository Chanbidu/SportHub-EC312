<?php
declare(strict_types=1);
require_once __DIR__.'/AccountService.php';

final class AccountGoogleLinkException extends RuntimeException
{
    public function __construct(string $vi, public readonly int $status, public readonly string $en) { parent::__construct($vi); }
}

/** The caller must verify the JWT signature with Google's library before passing claims. */
final class AccountGoogleLink
{
    public static function claims(array $claims, string $clientId, string $nonce, ?int $now = null): array
    {
        $now ??= time();
        if (!in_array($claims['iss'] ?? null, ['accounts.google.com','https://accounts.google.com'], true)
            || !is_string($claims['aud'] ?? null) || $claims['aud'] !== $clientId
            || isset($claims['azp']) && $claims['azp'] !== $clientId
            || !is_int($claims['exp'] ?? null) || $claims['exp'] <= $now
            || !is_int($claims['iat'] ?? null) || $claims['iat'] > $now + 60
            || $claims['iat'] < $now - 3600
            || !is_string($claims['nonce'] ?? null) || !hash_equals($nonce, $claims['nonce'])) {
            throw new AccountGoogleLinkException('Xác thực Google không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.',401,'Google verification is invalid or expired. Please try again.');
        }
        $subject = $claims['sub'] ?? null;
        $email = $claims['email'] ?? null;
        if (!is_string($subject) || !preg_match('/^[A-Za-z0-9_-]{1,255}$/D',$subject)
            || !is_string($email) || !filter_var($email,FILTER_VALIDATE_EMAIL) || ($claims['email_verified'] ?? false) !== true) {
            throw new AccountGoogleLinkException('Tài khoản Google cần có email đã xác thực.',422,'The Google account must have a verified email address.');
        }
        return ['google_id'=>$subject,'email'=>strtolower(trim($email))];
    }

    public static function link(PDO $pdo, array $actor, array $verified, string $password): array
    {
        $pdo->beginTransaction();
        try {
            $q=$pdo->prepare('SELECT user_id,email,password_hash,google_id,session_version,is_banned,account_activation_hash FROM users WHERE user_id=? FOR UPDATE');
            $q->execute([(int)$actor['user_id']]); $user=$q->fetch(PDO::FETCH_ASSOC);
            if (!$user || (int)$user['is_banned'] === 1 || (string)$user['session_version'] !== (string)$actor['session_version']) {
                throw new AccountGoogleLinkException('Phiên đăng nhập đã thay đổi. Vui lòng đăng nhập lại.',401,'The signed-in session changed. Please sign in again.');
            }
            if (strtolower(trim($user['email'])) !== $verified['email']) {
                throw new AccountGoogleLinkException('Hãy chọn tài khoản Google có cùng email với tài khoản SportHub hiện tại.',409,'Choose the Google account with the same email as your current SportHub account.');
            }
            $existing=(string)($user['google_id'] ?? '');
            if ($existing !== '' && !hash_equals($existing,$verified['google_id'])) {
                throw new AccountGoogleLinkException('Tài khoản đã liên kết với một tài khoản Google khác.',409,'This account is already linked to a different Google account.');
            }
            if ($existing === '') {
                if (empty($user['password_hash']) || !password_verify($password,$user['password_hash'])) {
                    throw new AccountGoogleLinkException('Mật khẩu SportHub hiện tại không đúng.',422,'The current SportHub password is incorrect.');
                }
                if (!empty($user['account_activation_hash'])) {
                    throw new AccountGoogleLinkException('Vui lòng xác thực email SportHub trước khi liên kết Google.',403,'Verify your SportHub email before linking Google.');
                }
                $q=$pdo->prepare('SELECT user_id FROM users WHERE google_id=? FOR UPDATE'); $q->execute([$verified['google_id']]);
                if ($q->fetchColumn()) throw new AccountGoogleLinkException('Tài khoản Google này đã được liên kết với tài khoản SportHub khác.',409,'This Google account is linked to another SportHub account.');
                $q=$pdo->prepare("UPDATE users SET google_id=?,auth_provider='google' WHERE user_id=?");
                $q->execute([$verified['google_id'],(int)$actor['user_id']]);
            }
            (new AccountService($pdo,(int)$actor['user_id'],(int)$actor['session_version']))->log($existing === '' ? 'google_linked' : 'google_reauthenticated');
            $pdo->commit();
            return ['linked'=>true,'already_linked'=>$existing !== '','google_id'=>$verified['google_id']];
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            if ($error instanceof PDOException && $error->getCode()==='23000') throw new AccountGoogleLinkException('Tài khoản Google đã được sử dụng. Vui lòng tải lại hồ sơ.',409,'The Google account is already in use. Please reload your profile.');
            throw $error;
        }
    }
}
