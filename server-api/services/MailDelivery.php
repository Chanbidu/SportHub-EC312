<?php

declare(strict_types=1);

use PHPMailer\PHPMailer\PHPMailer;

require_once __DIR__ . '/../vendor/autoload.php';

/**
 * Centralized mail delivery with automatic local Mailpit fallback.
 *
 * - Attempts the configured primary SMTP server first (e.g. Gmail SMTP when
 *   valid credentials are provided in `.env`).
 * - In local/development/testing environments (`APP_ENV`), if primary SMTP is
 *   unconfigured or fails (e.g. expired/revoked Gmail App Password), falls back
 *   transparently to the local Mailpit container (`mailpit:1025`).
 * - Never falls back to unauthenticated local relays in production.
 */
final class MailDelivery
{
    public static function isLocalEnvironment(): bool
    {
        $env = strtolower(trim((string)(getenv('APP_ENV') ?: '')));
        return in_array($env, ['local', 'development', 'testing'], true);
    }

    public static function fallbackWebUrl(): string
    {
        return rtrim(
            trim((string)(getenv('MAIL_FALLBACK_WEB_URL') ?: 'http://localhost:8025')),
            '/'
        );
    }

    public static function hasPrimarySmtpConfig(): bool
    {
        $host = strtolower(trim((string)(getenv('MAIL_HOST') ?: '')));
        if ($host === '') {
            return false;
        }

        if (in_array($host, ['mailpit', 'mailhog', 'localhost', '127.0.0.1'], true)) {
            return true;
        }

        $username = trim((string)(getenv('MAIL_USERNAME') ?: ''));
        $password = (string)preg_replace('/\s+/', '', (string)(getenv('MAIL_PASSWORD') ?: ''));

        return $username !== '' && $password !== '';
    }

    /**
     * Build a configured PHPMailer instance using environment settings and
     * optional per-call overrides.
     *
     * @param array<string, mixed> $overrides
     */
    public static function createMailer(array $overrides = []): PHPMailer
    {
        $host = trim((string)($overrides['host'] ?? (getenv('MAIL_HOST') ?: 'smtp.gmail.com')));
        $port = (int)($overrides['port'] ?? (getenv('MAIL_PORT') ?: 587));
        $username = trim((string)($overrides['username'] ?? (getenv('MAIL_USERNAME') ?: '')));
        $password = (string)preg_replace('/\s+/', '', (string)($overrides['password'] ?? (getenv('MAIL_PASSWORD') ?: '')));
        $fromName = trim((string)(getenv('MAIL_FROM_NAME') ?: 'SportHub'), " \"'");
        $encryption = strtolower(trim((string)($overrides['encryption'] ?? (getenv('MAIL_ENCRYPTION') ?: ''))));
        $timeout = (int)($overrides['timeout'] ?? 10);

        $mail = new PHPMailer(true);
        $mail->isSMTP();
        $mail->Host = $host;
        $mail->Port = $port;
        $mail->Timeout = $timeout > 0 ? $timeout : 10;
        $mail->CharSet = 'UTF-8';

        $useAuth = $username !== '' && $password !== '';
        $mail->SMTPAuth = $useAuth;
        if ($useAuth) {
            $mail->Username = $username;
            $mail->Password = $password;
        }

        if ($encryption === 'none' || ($encryption === '' && in_array($port, [25, 1025], true))) {
            $mail->SMTPSecure = '';
            $mail->SMTPAutoTLS = false;
        } elseif ($encryption === 'ssl' || $port === 465) {
            $mail->SMTPSecure = PHPMailer::ENCRYPTION_SMTPS;
        } else {
            $mail->SMTPSecure = PHPMailer::ENCRYPTION_STARTTLS;
        }

        $fromEmail = ($username !== '' && filter_var($username, FILTER_VALIDATE_EMAIL))
            ? $username
            : 'noreply@sporthub.local';
        $mail->setFrom($fromEmail, $fromName !== '' ? $fromName : 'SportHub');

        return $mail;
    }

    /**
     * Send an email via primary SMTP, falling back to local Mailpit when
     * running in a local/development/testing environment.
     *
     * @return array{
     *     sent: bool,
     *     driver: 'smtp'|'mailpit'|'none',
     *     primary_error: ?string,
     *     fallback_error: ?string,
     *     inbox_url: ?string
     * }
     */
    public static function send(
        string $toEmail,
        string $subject,
        string $htmlBody,
        ?string $toName = null,
        ?string $altBody = null
    ): array {
        $primaryError = null;
        $fallbackError = null;

        if (self::hasPrimarySmtpConfig()) {
            try {
                $mail = self::createMailer(['timeout' => 10]);
                self::sendVia($mail, $toEmail, $subject, $htmlBody, $toName, $altBody);
                return [
                    'sent' => true,
                    'driver' => 'smtp',
                    'primary_error' => null,
                    'fallback_error' => null,
                    'inbox_url' => null,
                ];
            } catch (Throwable $e) {
                $primaryError = $e->getMessage();
                error_log('[MailDelivery] Primary SMTP failed: ' . $primaryError);
            }
        } else {
            $primaryError = 'Primary SMTP is not configured.';
        }

        if (self::isLocalEnvironment()) {
            try {
                $fallbackHost = trim((string)(getenv('MAIL_FALLBACK_HOST') ?: 'mailpit'));
                $fallbackPort = (int)(getenv('MAIL_FALLBACK_PORT') ?: 1025);
                $mail = self::createMailer([
                    'host' => $fallbackHost !== '' ? $fallbackHost : 'mailpit',
                    'port' => $fallbackPort > 0 ? $fallbackPort : 1025,
                    'username' => '',
                    'password' => '',
                    'encryption' => 'none',
                    'timeout' => 5,
                ]);
                self::sendVia($mail, $toEmail, $subject, $htmlBody, $toName, $altBody);
                return [
                    'sent' => true,
                    'driver' => 'mailpit',
                    'primary_error' => $primaryError,
                    'fallback_error' => null,
                    'inbox_url' => self::fallbackWebUrl(),
                ];
            } catch (Throwable $e) {
                $fallbackError = $e->getMessage();
                error_log('[MailDelivery] Local Mailpit fallback failed: ' . $fallbackError);
            }
        }

        return [
            'sent' => false,
            'driver' => 'none',
            'primary_error' => $primaryError,
            'fallback_error' => $fallbackError,
            'inbox_url' => null,
        ];
    }

    private static function sendVia(
        PHPMailer $mail,
        string $toEmail,
        string $subject,
        string $htmlBody,
        ?string $toName,
        ?string $altBody
    ): void {
        if (method_exists($mail, 'clearAllRecipients')) {
            $mail->clearAllRecipients();
        }
        $mail->addAddress($toEmail, (string)($toName ?? ''));
        $mail->isHTML(true);
        $mail->Subject = $subject;
        $mail->Body = $htmlBody;
        if ($altBody !== null && $altBody !== '') {
            $mail->AltBody = $altBody;
        }
        $mail->send();
    }
}
