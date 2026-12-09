<?php

/**
 * @file
 * Placeholder health endpoint. Replaced by the platform_health module (S02).
 */

header('Content-Type: application/json');
header('Cache-Control: no-store');
echo json_encode(['status' => 'ok', 'checks' => [], 'placeholder' => TRUE]);
