#!/usr/bin/env python3
"""Install ZoSan admin (4 rewritten files + safe router patch).

Usage:
  py install_admin.py D:\\ZoSan --dry-run
  py install_admin.py D:\\ZoSan

Requires the previous ZoSan auth-session migration / installer before running.
Safeguards: validate anchors before writing; create timestamped backups.
"""
import argparse
import datetime
import re
import shutil
import subprocess
from pathlib import Path

PACKAGE = Path(__file__).resolve().parent.parent
DISPATCH = "$router->dispatch(\n    $method,\n    $request_uri\n);"

ROUTES = """
/* ============================================================
 * ZOSAN ADMIN API — CRUD + detail + variants + inventory
 * All protected by requireAdmin() in the PHP controllers.
 * ============================================================ */
$router->add('GET', 'admin/dashboard', [
    'file' => 'AdminDashboardController.php',
    'class' => 'AdminDashboardController',
    'method' => 'index',
]);
$router->add('GET', 'admin/products/metadata', [
    'file' => 'AdminProductController.php',
    'class' => 'AdminProductController',
    'method' => 'metadata',
]);
$router->add('GET', 'admin/products', [
    'file' => 'AdminProductController.php',
    'class' => 'AdminProductController',
    'method' => 'index',
]);
$router->add('GET', 'admin/products/{identifier}', [
    'file' => 'AdminProductController.php',
    'class' => 'AdminProductController',
    'method' => 'show',
]);
$router->add('POST', 'admin/products', [
    'file' => 'AdminProductController.php',
    'class' => 'AdminProductController',
    'method' => 'store',
]);
$router->add('PUT', 'admin/products/{identifier}', [
    'file' => 'AdminProductController.php',
    'class' => 'AdminProductController',
    'method' => 'update',
]);
$router->add('DELETE', 'admin/products/{identifier}', [
    'file' => 'AdminProductController.php',
    'class' => 'AdminProductController',
    'method' => 'destroy',
]);
$router->add('POST', 'admin/products/{identifier}/restore', [
    'file' => 'AdminProductController.php',
    'class' => 'AdminProductController',
    'method' => 'restore',
]);
$router->add('POST', 'admin/products/{identifier}/stock', [
    'file' => 'AdminProductController.php',
    'class' => 'AdminProductController',
    'method' => 'adjustStock',
]);
$router->add('POST', 'admin/products/{identifier}/variants', [
    'file' => 'AdminProductController.php',
    'class' => 'AdminProductController',
    'method' => 'createVariant',
]);
$router->add('PATCH', 'admin/products/{identifier}/variants/{variantId}', [
    'file' => 'AdminProductController.php',
    'class' => 'AdminProductController',
    'method' => 'updateVariant',
]);
"""


def change_router(source: str) -> str:
    if source.count(DISPATCH) != 1:
        raise ValueError('Router must contain one dispatch block. Refusing to overwrite customized router.')
    # Remove only the *old* two read-only admin routes, wherever they were placed.
    for route in ['admin/dashboard', 'admin/products']:
        pattern = (r"\$router->add\(\s*'GET',\s*'" + re.escape(route) +
                   r"'\s*,\s*\[[\s\S]*?\]\s*\);")
        source, count = re.subn(pattern, '', source, count=1)
        if count not in (0, 1):
            raise ValueError('Unexpected route count')
    # Other (perhaps already-existing) admin APIs must not be silently replaced.
    other_admin = re.findall(r"\$router->add\(\s*'(?:GET|POST|PUT|PATCH|DELETE)',\s*'(admin/[^']+)'", source)
    new_admin = re.findall(r"\$router->add\(\s*'(?:GET|POST|PUT|PATCH|DELETE)',\s*'(admin/[^']+)'", ROUTES)
    overlap = sorted(set(other_admin) & set(new_admin))
    if overlap:
        raise ValueError('Admin routes already installed: ' + ', '.join(overlap))
    source = source.replace(DISPATCH, '// Final router dispatch moved after every admin route.', 1)
    source = source.replace('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS',
                            'Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS')
    return source.rstrip() + '\n\n' + ROUTES + '\n' + DISPATCH + '\n'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('repository', help='ZoSan root e.g. D:\\ZoSan')
    parser.add_argument('--dry-run', action='store_true')
    args = parser.parse_args()
    root = Path(args.repository).expanduser().resolve()
    api = root / 'server-api'
    frontend = root / 'web-client' / 'src' / 'pages' / 'admin'
    if not (api / 'routes' / 'api.php').exists() or not frontend.exists():
        parser.error('Target is not a ZoSan project root (missing server-api/routes/api.php or admin UI folder).')

    # Accept the two explicitly supported revocation implementations.
    # Do not require auth_version text in schema.sql: a migration may already
    # have been applied directly to the running database.
    auth = (api / 'controllers' / 'auth-controller.php').read_text(encoding='utf-8-sig')
    middleware = (api / 'middleware' / 'auth.php').read_text(encoding='utf-8-sig')
    router_source = (api / 'routes' / 'api.php').read_text(encoding='utf-8-sig')
    version_based = (
        "$_SESSION['session_version']" in auth
        and 'session_version' in middleware
        and 'function requireAuth' in middleware
        and 'requireAuth();' in router_source
    )
    registry_based = (
        'zosanRegisterAuthenticatedSession($user)' in auth
        and (api / 'middleware' / 'session-security.php').is_file()
        and 'zosanRequireValidSession' in middleware
    )
    if not (version_based or registry_based):
        parser.error('Install a supported session revocation package FIRST; see README.')
    print('Auth integration:', 'session_version' if version_based else 'auth_version + session registry')
    print('Database migration must be applied separately; this installer does not validate the live database.')

    replacements = {
        api / 'controllers' / 'AdminDashboardController.php': PACKAGE / 'server-api/controllers/AdminDashboardController.php',
        api / 'controllers' / 'AdminProductController.php': PACKAGE / 'server-api/controllers/AdminProductController.php',
        frontend / 'DashboardAdmin.jsx': PACKAGE / 'web-client/src/pages/admin/DashboardAdmin.jsx',
        frontend / 'Products.jsx': PACKAGE / 'web-client/src/pages/admin/Products.jsx',
    }
    router = api / 'routes' / 'api.php'
    new_router = change_router(router.read_text(encoding='utf-8-sig'))
    for target, file in replacements.items():
        if not file.is_file():
            parser.error('Missing package file: ' + str(file))
    if args.dry_run:
        for target in list(replacements) + [router]:
            print('WOULD UPDATE:', target)
        print('DRY RUN PASSED; no files changed.')
        return

    backup = root / ('zosan-admin-backup-' + datetime.datetime.now().strftime('%Y%m%d_%H%M%S'))
    backup.mkdir(parents=True, exist_ok=False)
    for target in list(replacements) + [router]:
        if target.exists():
            previous = backup / target.relative_to(root)
            previous.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(target, previous)
    for target, file in replacements.items():
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(file, target)
        print('UPDATED', target)
    router.write_text(new_router, encoding='utf-8')
    print('UPDATED', router)
    php = shutil.which('php')
    if php:
        for target in [router, *(p for p in replacements if p.suffix == '.php')]:
            result = subprocess.run([php, '-l', str(target)], capture_output=True, text=True)
            if result.returncode:
                print(result.stdout, result.stderr)
                raise SystemExit('PHP syntax error; restore backups at ' + str(backup))
            print('PHP syntax OK', target)
    print('Backup:', backup)
    print('Install completed. Restart backend, log in as admin and test the endpoints.')

if __name__ == '__main__':
    main()
