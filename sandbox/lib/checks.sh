# Helpers for quest check scripts. Each check script exits 0 when its objective is done.
field()         { getent "$1" "$2" | cut -d: -f"$3"; }
gid_is()        { [ "$(field group "$1" 3)" = "$2" ]; }
uid_is()        { [ "$(field passwd "$1" 3)" = "$2" ]; }
in_group()      { id -nG "$1" 2>/dev/null | tr ' ' '\n' | grep -qx "$2"; }
has_password()  { [ "$(passwd -S "$1" 2>/dev/null | awk '{print $2}')" = P ]; }
gecos_starts()  { field passwd "$1" 5 | grep -q "^$2"; }
home_shell_ok() {
  [ "$(field passwd "$1" 6)" = "/home/$1" ] && [ -d "/home/$1" ] \
    && [ "$(stat -c %U "/home/$1")" = "$1" ] && [ "$(field passwd "$1" 7)" = /bin/bash ]
}
