#!/usr/bin/env python
import os
import sys


def main() -> None:
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
    from django.core.management import execute_from_command_line

    args = sys.argv[:]
    if len(args) == 1:
        args.append("runserver")
        args.append("127.0.0.1:8000")
    execute_from_command_line(args)


if __name__ == "__main__":
    main()
