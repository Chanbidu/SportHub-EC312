<?php

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception;

require_once __DIR__ . '/../vendor/autoload.php';

$mail = new PHPMailer(true);

$mail->isSMTP();

$mail->Host =
    getenv('MAIL_HOST') ?: 'smtp.gmail.com';

$mail->SMTPAuth = true;

$mail->Username =
    getenv('MAIL_USERNAME');

$mail->Password =
    getenv('MAIL_PASSWORD');

$mail->SMTPSecure =
    PHPMailer::ENCRYPTION_STARTTLS;

$mail->Port =
    (int)(
        getenv('MAIL_PORT') ?: 587
    );

$mail->Timeout = 15;
$mail->CharSet = 'UTF-8';

$mail->setFrom(
    getenv('MAIL_USERNAME'),
    'SportHub'
);

return $mail;
