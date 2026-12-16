/* Compatibility for cached pages. Inactivity no longer signs people out. */
(() => {
 document.documentElement.classList.remove('session-idle-locked');
 document.querySelectorAll('.session-idle-toast').forEach(toast=>toast.remove());
})();
