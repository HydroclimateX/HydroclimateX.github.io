import os
import stat

import pytest

from scripts.set_env_secret import replace_secret


def test_replaces_only_the_requested_secret_as_single_quoted_0600_entry(tmp_path):
    env_file = tmp_path / ".env"
    env_file.write_text("OTHER=keep\nANALYTICS_ADMIN_PASSWORD_HASH=old\nLAST=ok\n", encoding="utf-8")
    env_file.chmod(0o644)

    replace_secret(env_file, "ANALYTICS_ADMIN_PASSWORD_HASH", "$argon2id$v=19$m=65536,t=3,p=4$salt$digest")

    assert env_file.read_text(encoding="utf-8") == (
        "OTHER=keep\n"
        "ANALYTICS_ADMIN_PASSWORD_HASH='$argon2id$v=19$m=65536,t=3,p=4$salt$digest'\n"
        "LAST=ok\n"
    )
    assert stat.S_IMODE(env_file.stat().st_mode) == 0o600
    assert os.listdir(tmp_path) == [".env"]


@pytest.mark.parametrize("value", ["", "line1\nline2", "contains'quote"])
def test_rejects_unsafe_values_without_changing_the_file(tmp_path, value):
    env_file = tmp_path / ".env"
    original = "ANALYTICS_ADMIN_PASSWORD_HASH=old\n"
    env_file.write_text(original, encoding="utf-8")

    with pytest.raises(ValueError):
        replace_secret(env_file, "ANALYTICS_ADMIN_PASSWORD_HASH", value)

    assert env_file.read_text(encoding="utf-8") == original
