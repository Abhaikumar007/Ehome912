<?php

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    exit('Method not allowed.');
}

function clean_line($value) {
    $str = trim((string)($value ?? ''));
    return str_replace(["\r", "\n", "\0"], ' ', $str);
}

$errors = [];

$name        = clean_line($_POST['name'] ?? '');
$email       = clean_line($_POST['email'] ?? '');
$msg_subject = clean_line($_POST['msg_subject'] ?? '');
$guest       = clean_line($_POST['guest'] ?? '');
$event       = clean_line($_POST['event'] ?? '');
$message     = trim(str_replace("\0", '', (string)($_POST['message'] ?? '')));

if ($name === '')    $errors[] = 'Name is required.';
if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    $errors[] = 'A valid email is required.';
}
if ($msg_subject === '' && $guest === '' && $event === '') {
    $errors[] = 'Subject is required.';
}
if ($message === '') $errors[] = 'Message is required.';

if (!empty($errors)) {
    http_response_code(400);
    echo implode(' ', $errors);
    exit;
}

// Cap lengths to prevent abuse
$name        = substr($name, 0, 120);
$msg_subject = substr($msg_subject, 0, 200);
$guest       = substr($guest, 0, 200);
$event       = substr($event, 0, 200);
$message     = substr($message, 0, 4000);

$EmailTo = 'armanmia7@gmail.com';
$Subject = 'New Message Received';

$Body  = "Name: {$name}\n";
$Body .= "Email: {$email}\n";
if ($msg_subject !== '') $Body .= "Subject: {$msg_subject}\n";
if ($guest !== '')       $Body .= "Guest: {$guest}\n";
if ($event !== '')       $Body .= "Event: {$event}\n";
$Body .= "Message:\n{$message}\n";

// Prevent header injection: use a fixed sender address and validated Reply-To
$headers = [
    'From: noreply@myeduhome.netlify.app',
    'Reply-To: ' . $email,
    'X-Mailer: PHP/' . phpversion(),
    'Content-Type: text/plain; charset=UTF-8',
];

$success = mail($EmailTo, $Subject, $Body, implode("\r\n", $headers));

if ($success) {
    echo 'success';
} else {
    http_response_code(500);
    echo 'Something went wrong :(';
}

?>