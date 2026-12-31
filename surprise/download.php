<?php
// Strictly restrict downloads to safe local image files within this directory
$requested = isset($_GET['image']) ? (string)$_GET['image'] : '';

// Reject empty input, URLs, or path traversal attempts
if ($requested === '' || strpos($requested, "\0") !== false) {
    http_response_code(400);
    exit('Invalid image parameter.');
}

// Allow only simple filenames (no slashes, schemes, or traversal)
$filename = basename($requested);
if ($filename !== $requested) {
    http_response_code(403);
    exit('Access denied.');
}

// Restrict to safe image extensions only
$allowedExtensions = ['png', 'jpg', 'jpeg', 'webp', 'gif'];
$ext = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
if (!in_array($ext, $allowedExtensions, true)) {
    http_response_code(403);
    exit('File type not allowed.');
}

$baseDir = realpath(__DIR__);
$targetPath = realpath(__DIR__ . DIRECTORY_SEPARATOR . $filename);

if ($baseDir === false || $targetPath === false || strpos($targetPath, $baseDir . DIRECTORY_SEPARATOR) !== 0 || !is_file($targetPath)) {
    http_response_code(404);
    exit('Image not found.');
}

$mimeMap = [
    'png'  => 'image/png',
    'jpg'  => 'image/jpeg',
    'jpeg' => 'image/jpeg',
    'webp' => 'image/webp',
    'gif'  => 'image/gif',
];

header('Content-Type: ' . $mimeMap[$ext]);
header('X-Content-Type-Options: nosniff');
header('Content-Disposition: attachment; filename="' . preg_replace('/[^a-zA-Z0-9._-]/', '_', $filename) . '"');
header('Content-Length: ' . filesize($targetPath));

readfile($targetPath);
exit;
?>
