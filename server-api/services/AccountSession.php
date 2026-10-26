<?php
declare(strict_types=1);

/** Tracks authenticated PHP sessions without exposing or storing their bearer IDs. */
final class AccountSession
{
    public static function hash(string $sessionId, string $version): string { return hash('sha256',$sessionId."\0".$version); }

    public static function device(string $agent): array
    {
        $browser=preg_match('/Edg\//i',$agent)?'Edge':(preg_match('/Firefox\//i',$agent)?'Firefox':(preg_match('/Chrome\//i',$agent)?'Chrome':(preg_match('/Safari\//i',$agent)?'Safari':null)));
        $os=preg_match('/Android/i',$agent)?'Android':(preg_match('/iPhone|iPad/i',$agent)?'iOS':(preg_match('/Windows/i',$agent)?'Windows':(preg_match('/Macintosh|Mac OS/i',$agent)?'macOS':(preg_match('/Linux/i',$agent)?'Linux':null))));
        $type=preg_match('/iPad|Tablet/i',$agent)?'tablet':(preg_match('/Mobile|Android|iPhone/i',$agent)?'mobile':($agent!==''?'desktop':'unknown'));
        return ['browser'=>$browser,'os'=>$os,'type'=>$type];
    }

    public static function track(PDO $pdo, int $userId): void
    {
        $hash=self::hash(session_id(),(string)$_SESSION['session_version']);
        if(($_SESSION['account_tracking_hash'] ?? '')===$hash && (int)($_SESSION['account_tracked_at'] ?? 0)>time()-60)return;
        try{
            $pdo->exec("SET time_zone='+00:00'");
            $agent=mb_substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''),0,2000);$device=self::device($agent);$ip=$_SERVER['REMOTE_ADDR'] ?? null;
            $ttl=max(60,(int)ini_get('session.gc_maxlifetime'));
            $q=$pdo->prepare('INSERT INTO user_sessions(user_id,session_token_hash,device_name,browser_name,operating_system,device_type,ip_address,user_agent,last_activity_at,expires_at) VALUES(?,?,?,?,?,?,?,?,NOW(),TIMESTAMPADD(SECOND,?,NOW())) ON DUPLICATE KEY UPDATE last_activity_at=NOW(),expires_at=VALUES(expires_at),ip_address=VALUES(ip_address),user_agent=VALUES(user_agent)');
            $q->execute([$userId,$hash,trim(($device['browser']??'').' '.($device['os']??''))?:null,$device['browser'],$device['os'],$device['type'],is_string($ip)&&filter_var($ip,FILTER_VALIDATE_IP)?$ip:null,$agent,$ttl]);
            $_SESSION['account_tracking_hash']=$hash;$_SESSION['account_tracked_at']=time();
        }catch(Throwable $e){error_log('Account session tracking unavailable: '.get_class($e));}
    }

    public static function revokeCurrent(PDO $pdo, int $userId): void
    {
        $q=$pdo->prepare('UPDATE user_sessions SET revoked_at=NOW() WHERE user_id=? AND session_token_hash=? AND revoked_at IS NULL');
        $q->execute([$userId,self::hash(session_id(),(string)($_SESSION['session_version'] ?? ''))]);
    }

    public static function list(PDO $pdo, int $userId): array
    {
        $pdo->exec("SET time_zone='+00:00'");self::track($pdo,$userId);$current=self::hash(session_id(),(string)$_SESSION['session_version']);
        $q=$pdo->prepare('SELECT session_id,session_token_hash,device_name,browser_name,operating_system,device_type,ip_address,user_agent,last_activity_at,created_at,expires_at FROM user_sessions WHERE user_id=? AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>NOW()) ORDER BY last_activity_at DESC,session_id DESC');$q->execute([$userId]);$rows=$q->fetchAll(PDO::FETCH_ASSOC);
        foreach($rows as &$row){
            $row['is_current']=hash_equals($current,$row['session_token_hash']);unset($row['session_token_hash']);
            foreach(['last_activity_at','created_at','expires_at'] as $key)if(is_string($row[$key] ?? null))$row[$key]=(new DateTimeImmutable($row[$key],new DateTimeZone('UTC')))->format(DATE_ATOM);
        }unset($row);
        return ['sessions'=>$rows,'total'=>count($rows),'database_tracking'=>true,'timezone'=>'UTC'];
    }
}
