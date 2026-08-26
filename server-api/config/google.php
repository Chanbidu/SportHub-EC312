<?php
// server-api/config/google.php

require_once __DIR__ . '/env.php';

return [
    'client_id' => getenv('GOOGLE_CLIENT_ID') ?: '',
];