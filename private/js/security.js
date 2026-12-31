/* ─────────────────────────────────────────────────────────────────
   security.js — Edu Home Protected Auth Guard
   - Immediate Pre-render DOM Shielding (zero flicker / data leakage)
   - 60-day cryptographically signed device session
   - Anti-tampering signature verification
   - Automatic redirect to login.html if unauthorized
   ───────────────────────────────────────────────────────────────── */

(function () {
    'use strict';

    // 1. Immediately hide page DOM before rendering
    if (document.documentElement) {
        document.documentElement.style.visibility = 'hidden';
    }

    const STORAGE_KEY = 'eduHome_auth';
    const AUTH_ENDPOINT = '/.netlify/functions/admin-auth';

    function redirectToLogin(reason) {
        const query = reason ? '?reason=' + encodeURIComponent(reason) : '';
        window.location.replace('login.html' + query);
    }

    async function verifySession() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) {
                redirectToLogin();
                return;
            }

            let session;
            try {
                session = JSON.parse(raw);
            } catch (e) {
                localStorage.removeItem(STORAGE_KEY);
                redirectToLogin('invalid');
                return;
            }

            if (!session || !session.authenticated || !session.token || !session.expiresAt) {
                localStorage.removeItem(STORAGE_KEY);
                redirectToLogin('invalid');
                return;
            }

            // Check if session has expired
            if (Date.now() > session.expiresAt) {
                localStorage.removeItem(STORAGE_KEY);
                redirectToLogin('expired');
                return;
            }

            // Verify cryptographic signature on Netlify server
            const res = await fetch(AUTH_ENDPOINT, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'verify', token: session.token })
            });

            if (!res.ok) {
                localStorage.removeItem(STORAGE_KEY);
                redirectToLogin(res.status === 401 ? 'tampered' : 'invalid');
                return;
            }

            const data = await res.json();
            if (!data || !data.valid) {
                localStorage.removeItem(STORAGE_KEY);
                redirectToLogin('tampered');
                return;
            }

            // Session is 100% valid! Restore page visibility
            if (document.documentElement) {
                document.documentElement.style.visibility = 'visible';
            }

            // Inject logout handler into UI once DOM is loaded
            setupLogoutUI();

        } catch (err) {
            console.error('[EduHome Auth Guard] Verification error:', err);
            redirectToLogin();
        }
    }

    function setupLogoutUI() {
        document.addEventListener('DOMContentLoaded', function () {
            // Check if there is a navbar to append a logout button
            const navbars = document.querySelectorAll('.navbar-nav');
            if (navbars.length > 0) {
                const targetNav = navbars[navbars.length - 1];
                if (!targetNav.querySelector('.auth-logout-item')) {
                    const li = document.createElement('li');
                    li.className = 'nav-item auth-logout-item ml-lg-2';
                    li.innerHTML = '<a class="nav-link" href="javascript:void(0)" onclick="eduHomeLogout()" style="color: #ef4444 !important; font-weight: 600;" title="Sign out of Edu Home"><i class="fas fa-sign-out-alt"></i> Logout</a>';
                    targetNav.appendChild(li);
                }
            }
        });
    }

    // Expose global logout function (clears both localStorage and server HttpOnly session cookie)
    window.eduHomeLogout = async function () {
        if (confirm('Are you sure you want to sign out of the Edu Home Portal?')) {
            localStorage.removeItem(STORAGE_KEY);
            try {
                await fetch(AUTH_ENDPOINT, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action: 'logout' })
                });
            } catch (e) {}
            window.location.replace('login.html?reason=logout');
        }
    };

    // Run verification immediately
    verifySession();
})();
