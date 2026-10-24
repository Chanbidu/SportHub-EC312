<?php
declare(strict_types=1);

// Apache serves this directory. Share the JSON error guard and router bootstrap
// with the root entry point so an uncaught controller error cannot emit HTML.
require_once dirname(__DIR__) . '/index.php';
