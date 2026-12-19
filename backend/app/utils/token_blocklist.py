"""Thread-safe in-memory JWT revocation store for logout invalidation."""

import threading
import time

_LOCK = threading.Lock()
_REVOKED_JTIS: dict[str, float] = {}


def _prune_expired_locked(now_ts: float) -> None:
    expired = [jti for jti, exp_ts in _REVOKED_JTIS.items() if exp_ts and exp_ts <= now_ts]
    for jti in expired:
        _REVOKED_JTIS.pop(jti, None)


def revoke_jti(jti: str | None, exp_timestamp: float | int | None = None) -> None:
    """Record a JWT ID as revoked until its natural expiration."""
    if not jti:
        return
    now_ts = time.time()
    exp_val = float(exp_timestamp) if exp_timestamp is not None else (now_ts + 86400.0)
    with _LOCK:
        _prune_expired_locked(now_ts)
        _REVOKED_JTIS[jti] = exp_val


def is_jti_revoked(jti: str | None) -> bool:
    """Return True if the JWT ID has been revoked and has not yet expired."""
    if not jti:
        return False
    now_ts = time.time()
    with _LOCK:
        exp_val = _REVOKED_JTIS.get(jti)
        if exp_val is None:
            return False
        if exp_val <= now_ts:
            _REVOKED_JTIS.pop(jti, None)
            return False
        return True


def clear_revoked_tokens() -> None:
    """Reset the in-memory blocklist (used for isolated unit tests)."""
    with _LOCK:
        _REVOKED_JTIS.clear()
