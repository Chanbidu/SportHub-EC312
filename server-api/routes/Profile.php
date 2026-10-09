<?php
// server-api/routes/profile.php

require_once __DIR__ . '/../controllers/profile-controller.php';

$parts = $parts ?? explode('/', $request);
$method = strtoupper($_SERVER['REQUEST_METHOD']);
$action = $parts[1] ?? '';

switch ($action) {
    case 'me':
        if ($method === 'GET') {
            handleProfileMe();
        }
        break;

    case '':
        if ($method === 'PUT') {
            handleProfileUpdateName();
        }
        break;

    case 'change-password':
        if ($method === 'POST') {
            handleProfileChangePassword();
        }
        break;

    case 'avatar':
        if ($method === 'POST') {
            handleProfileAvatar();
        }
        break;

    case 'avatar-file':
        if ($method === 'GET') {
            handleProfileAvatarFile();
        }
        break;

    case 'delete':
        if ($method === 'DELETE' || $method === 'POST') {
            handleProfileDeleteAccount();
        }
        break;

    default:
        sendProfileJsonResponse(false, 'Chức năng profile không tồn tại', [], 404);
        break;
}