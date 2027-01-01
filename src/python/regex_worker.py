"""Run one regex conversion in a separate process for the HTTP server."""
import json
import sys

from automata_integration import regex_to_automaton

LINUX_ADDRESS_SPACE_LIMIT = 512 * 1024 * 1024


def limit_linux_address_space():
    if not sys.platform.startswith("linux"):
        return
    import resource

    soft, hard = resource.getrlimit(resource.RLIMIT_AS)
    limits = [LINUX_ADDRESS_SPACE_LIMIT]
    limits.extend(value for value in (soft, hard) if value != resource.RLIM_INFINITY)
    limit = min(limits)
    resource.setrlimit(resource.RLIMIT_AS, (limit, limit))


def main():
    limit_linux_address_space()
    payload = json.load(sys.stdin)
    try:
        result = {"automaton": regex_to_automaton(payload)}
    except MemoryError:
        result = {"error": "Regex conversion ran out of memory or exceeded its memory limit."}
    except ValueError as exc:
        result = {"error": str(exc)}
    json.dump(result, sys.stdout)


if __name__ == "__main__":
    main()
