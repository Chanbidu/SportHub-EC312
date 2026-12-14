<?php

declare(strict_types=1);

/**
 * ZoSan lightweight .env loader.
 * Preserves existing process/Docker environment variables and only fills
 * unset keys from server-api/.env or the project root .env file.
 */
if (!function_exists('zosanLoadEnvFile')) {
    function zosanLoadEnvFile(string $path): void
    {
        if (!is_file($path) || !is_readable($path)) {
            return;
        }

        $lines = file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if (!is_array($lines)) {
            return;
        }

        foreach ($lines as $rawLine) {
            $line = trim($rawLine);
            if ($line === '' || str_starts_with($line, '#') || !str_contains($line, '=')) {
                continue;
            }

            [$key, $value] = explode('=', $line, 2);
            $key = trim($key);
            if ($key === '' || !preg_match('/^[A-Za-z_][A-Za-z0-9_]*$/', $key)) {
                continue;
            }

            $existing = getenv($key);
            if ($existing !== false && $existing !== '') {
                continue;
            }

            $value = trim($value);
            if (
                strlen($value) >= 2
                && (
                    ($value[0] === '"' && str_ends_with($value, '"'))
                    || ($value[0] === "'" && str_ends_with($value, "'"))
                )
            ) {
                $value = substr($value, 1, -1);
            }

            putenv($key . '=' . $value);
            $_ENV[$key] = $value;
            $_SERVER[$key] = $value;
        }
    }
}

zosanLoadEnvFile(dirname(__DIR__) . '/.env');
zosanLoadEnvFile(dirname(__DIR__, 2) . '/.env');
