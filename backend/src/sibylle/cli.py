"""The `sibylle` command."""

import argparse
import asyncio
import base64
import json
import re
import secrets
import sys
import uuid
from collections.abc import Callable, Sequence
from datetime import date, datetime, time, timedelta

from sibylle import clock

_UNITS = {"s": "seconds", "m": "minutes", "h": "hours", "d": "days", "w": "weeks"}


def parse_duration(text: str) -> timedelta:
    """`2h`, `30m`, `1d12h`, `90s`, `1w`…"""
    parts = re.findall(r"(\d+)([smhdw])", text)
    if not parts or "".join(n + u for n, u in parts) != text:
        raise argparse.ArgumentTypeError(f"durée invalide : {text!r} (exemples : 2h, 30m, 1d12h)")
    return timedelta(**{_UNITS[unit]: int(n) for n, unit in parts})


def parse_instant(text: str) -> datetime:
    instant = datetime.fromisoformat(text)
    if instant.tzinfo is None:
        raise argparse.ArgumentTypeError("l'instant doit avoir un fuseau, par exemple +01:00")
    return instant


def _openapi(_: argparse.Namespace) -> None:
    from sibylle.main import create_app

    json.dump(create_app().openapi(), sys.stdout, ensure_ascii=False, indent=2)
    sys.stdout.write("\n")


def _clock_set(args: argparse.Namespace) -> None:
    clock.set_fake_now(args.instant)
    print(clock.now().isoformat())


def _clock_advance(args: argparse.Namespace) -> None:
    clock.advance_fake(args.duration)
    print(clock.now().isoformat())


def _clock_show(_: argparse.Namespace) -> None:
    print(clock.now().isoformat())


def _worker(args: argparse.Namespace) -> None:
    from sibylle.worker.main import alive, run_worker

    if args.check:
        sys.exit(0 if alive() else 1)
    asyncio.run(run_worker())


def _migrate(_: argparse.Namespace) -> None:
    from sibylle.config import get_settings
    from sibylle.db.migrate import upgrade
    from sibylle.logs import configure_logging

    configure_logging(get_settings().log_level)
    upgrade()


def _serve(args: argparse.Namespace) -> None:
    """Migrations, then one uvicorn process: the WebSocket hub lives in memory, so a single
    process serves every browser. The visitor's address comes from X-Forwarded-For, trusted
    from the addresses in FORWARDED_ALLOW_IPS (`*` in the container, which only nginx reaches).
    No access log: no visitor address is written down; each request leaves a line of its own
    (api/request_log.py). `log_config=None` keeps uvicorn's other lines on the JSON handler."""
    import uvicorn

    _migrate(args)
    uvicorn.run(
        "sibylle.main:create_app",
        factory=True,
        host=args.host,
        port=args.port,
        proxy_headers=True,
        access_log=False,
        log_config=None,
    )


def _jobs_run(args: argparse.Namespace) -> None:
    from sibylle.db.session import dispose_engine
    from sibylle.worker.jobs import REGISTRY

    if args.name not in REGISTRY:
        raise SystemExit(f"tâche inconnue : {args.name} (voir `sibylle jobs list`)")

    async def run() -> None:
        try:
            result = await REGISTRY[args.name].run()
            print(f"{args.name}: {result}")
        finally:
            await dispose_engine()

    asyncio.run(run())


def _seed_demo(_: argparse.Namespace) -> None:
    from sibylle.db.session import dispose_engine
    from sibylle.seed import seed_demo

    async def run() -> None:
        try:
            print(await seed_demo())
        finally:
            await dispose_engine()

    asyncio.run(run())


def _coins_grant(args: argparse.Namespace) -> None:
    from sibylle.db.session import dispose_engine
    from sibylle.worker.jobs import grant_weekly_coins

    async def run() -> None:
        try:
            print(f"grant_weekly_coins: {await grant_weekly_coins(args.org)}")
        finally:
            await dispose_engine()

    asyncio.run(run())


def _games_pay_runner(args: argparse.Namespace) -> None:
    from sibylle.db.session import dispose_engine
    from sibylle.worker.jobs import pay_runner_week

    async def run() -> None:
        try:
            print(f"pay_runner_week: {await pay_runner_week(args.org)}")
        finally:
            await dispose_engine()

    asyncio.run(run())


def _games_reveal_pixel(args: argparse.Namespace) -> None:
    from sibylle.db.session import dispose_engine
    from sibylle.worker.jobs import reveal_pixel_puzzles

    async def run() -> None:
        try:
            print(f"reveal_pixel_puzzles: {await reveal_pixel_puzzles(args.org)}")
        finally:
            await dispose_engine()

    asyncio.run(run())


def _seasons_close(args: argparse.Namespace) -> None:
    from sibylle.db.session import dispose_engine
    from sibylle.worker.jobs import close_finished_seasons

    async def run() -> None:
        try:
            print(f"close_finished_seasons: {await close_finished_seasons(args.org)}")
        finally:
            await dispose_engine()

    asyncio.run(run())


def _secret_code_add(args: argparse.Namespace) -> None:
    from sibylle.db.session import dispose_engine, transaction
    from sibylle.domain.seasons import PARIS
    from sibylle.services.collection import add_secret_code

    expires_at = datetime.combine(args.before, time(), PARIS) if args.before else None

    async def run() -> None:
        try:
            async with transaction() as session:
                await add_secret_code(session, args.code, args.item_key, expires_at=expires_at)
            print(f"code ajouté pour {args.item_key}")
        except LookupError as error:
            raise SystemExit(f"objet inconnu : {args.item_key}") from error
        finally:
            await dispose_engine()

    asyncio.run(run())


def _wheel_force(args: argparse.Namespace) -> None:
    from sibylle.config import get_settings
    from sibylle.domain.wheel import parse_outcome

    settings = get_settings()
    if settings.environment != "development":
        sys.exit("sibylle wheel force ne sert qu'en développement")
    path = settings.wheel_force_file
    if args.off:
        path.unlink(missing_ok=True)
        print("tirages forcés effacés")
        return
    if args.always:
        if len(args.outcomes) != 1:
            sys.exit("--always prend un seul tirage")
        try:
            parse_outcome(args.outcomes[0])
        except ValueError, StopIteration:
            sys.exit(f"tirage inconnu : {args.outcomes[0]!r}")
        path.write_text(f"*{args.outcomes[0]}\n", encoding="utf-8")
        print(f"{path.resolve()} : {args.outcomes[0]} à chaque tour")
        return
    for outcome in args.outcomes:
        try:
            parse_outcome(outcome)
        except ValueError, StopIteration:
            sys.exit(f"tirage inconnu : {outcome!r}")
    if args.outcomes:
        with path.open("a", encoding="utf-8") as file:
            file.writelines(f"{outcome}\n" for outcome in args.outcomes)
    queued = path.read_text(encoding="utf-8").split() if path.exists() else []
    print(f"{path.resolve()} : {' '.join(queued) or '(aucun)'}")


def _orgs_deleted(_: argparse.Namespace) -> None:
    from sibylle.db.session import dispose_engine, transaction
    from sibylle.services.orgs import deleted_orgs

    async def run() -> None:
        try:
            async with transaction() as session:
                found = await deleted_orgs(session)
                for org in found:
                    assert org.deleted_at is not None
                    print(f"{org.id}  {org.deleted_at:%Y-%m-%d %H:%M %Z}  {org.title}")
            if not found:
                print("aucune rédaction supprimée")
        finally:
            await dispose_engine()

    asyncio.run(run())


def _orgs_restore(args: argparse.Namespace) -> None:
    from sibylle.db.session import dispose_engine, transaction
    from sibylle.services.orgs import restore_org

    async def run() -> None:
        try:
            async with transaction() as session:
                org = await restore_org(session, args.org_id)
                print(f"rédaction restaurée : {org.title}")
        except LookupError as error:
            raise SystemExit(f"aucune rédaction supprimée : {args.org_id}") from error
        finally:
            await dispose_engine()

    asyncio.run(run())


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def gen_secrets() -> dict[str, str]:
    """Fresh secrets for deploy/.env: the PostgreSQL password and the VAPID key pair (the public
    key as browsers want it, the private one as pywebpush reads it)."""
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

    key = ec.generate_private_key(ec.SECP256R1())
    public = key.public_key().public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)
    return {
        "POSTGRES_PASSWORD": secrets.token_urlsafe(32),
        "VAPID_PUBLIC_KEY": _b64url(public),
        "VAPID_PRIVATE_KEY": _b64url(key.private_numbers().private_value.to_bytes(32, "big")),
    }


def _gen_secrets(_: argparse.Namespace) -> None:
    for name, value in gen_secrets().items():
        print(f"{name}={value}")


def _jobs_list(_: argparse.Namespace) -> None:
    from sibylle.worker.jobs import REGISTRY

    for job in REGISTRY.values():
        cron = " ".join(f"{field}={value}" for field, value in job.cron.items())
        print(f"{job.name}\t{cron}")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="sibylle", description="Sibylle : outils du serveur")
    commands = parser.add_subparsers(dest="command", required=True)

    commands.add_parser("openapi", help="écrit le schéma OpenAPI sur la sortie standard")

    clock_parser = commands.add_parser("clock", help="horloge simulée (SIBYLLE_CLOCK=fake)")
    clock_commands = clock_parser.add_subparsers(dest="clock_command", required=True)
    set_parser = clock_commands.add_parser("set", help="pose l'instant simulé")
    set_parser.add_argument("instant", type=parse_instant)
    advance_parser = clock_commands.add_parser("advance", help="avance l'horloge simulée")
    advance_parser.add_argument("duration", type=parse_duration)
    clock_commands.add_parser("show", help="affiche l'instant courant")

    serve_parser = commands.add_parser(
        "serve", help="applique les migrations puis lance le serveur (un seul processus)"
    )
    serve_parser.add_argument("--host", default="0.0.0.0")
    serve_parser.add_argument("--port", type=int, default=8000)
    commands.add_parser("migrate", help="applique les migrations de la base")

    worker_parser = commands.add_parser("worker", help="lance le processus de tâches planifiées")
    worker_parser.add_argument(
        "--check",
        action="store_true",
        help="vérifie que le worker tourne (contrôle de santé du conteneur)",
    )

    jobs_parser = commands.add_parser("jobs", help="tâches du worker")
    jobs_commands = jobs_parser.add_subparsers(dest="jobs_command", required=True)
    run_parser = jobs_commands.add_parser("run", help="exécute une tâche une fois")
    run_parser.add_argument("name")
    jobs_commands.add_parser("list", help="liste les tâches et leur planning")

    coins_parser = commands.add_parser("coins", help="pièces")
    coins_commands = coins_parser.add_subparsers(dest="coins_command", required=True)
    grant_parser = coins_commands.add_parser(
        "grant",
        help="convertit les lauriers en or de la semaine (toutes les rédactions, ou une seule)",
    )
    grant_parser.add_argument("--org", type=uuid.UUID, help="identifiant d'une rédaction")

    games_parser = commands.add_parser("games", help="jeux de la semaine")
    games_commands = games_parser.add_subparsers(dest="games_command", required=True)
    pay_parser = games_commands.add_parser(
        "pay-runner",
        help="verse les gains de la course de la semaine écoulée (toutes les rédactions, ou une)",
    )
    pay_parser.add_argument("--org", type=uuid.UUID, help="identifiant d'une rédaction")
    reveal_parser = games_commands.add_parser(
        "reveal-pixel",
        help="dévoile les pixels, termine et lance les dessins (toutes, ou une rédaction)",
    )
    reveal_parser.add_argument("--org", type=uuid.UUID, help="identifiant d'une rédaction")

    seasons_parser = commands.add_parser("seasons", help="saisons")
    seasons_commands = seasons_parser.add_subparsers(dest="seasons_command", required=True)
    close_parser = seasons_commands.add_parser(
        "close", help="clôture les saisons finies (toutes les rédactions, ou une seule)"
    )
    close_parser.add_argument("--org", type=uuid.UUID, help="identifiant d'une rédaction")

    wheel_parser = commands.add_parser("wheel", help="roue de la fortune")
    wheel_commands = wheel_parser.add_subparsers(dest="wheel_command", required=True)
    force_parser = wheel_commands.add_parser(
        "force",
        help="en développement : impose les prochains tirages, dans l'ordre (laurel, respin,"
        " wordle_double, headline, coins, color_coupon, chest:volley,"
        " chest:frame_coupon, chest:animation_coupon, chest:scoop)",
    )
    force_parser.add_argument("outcomes", nargs="*")
    force_parser.add_argument("--off", action="store_true", help="efface les tirages imposés")
    force_parser.add_argument(
        "--always", action="store_true", help="impose ce tirage à chaque tour, jusqu'à --off"
    )

    code_parser = commands.add_parser("secret-code", help="codes secrets de la collection")
    code_commands = code_parser.add_subparsers(dest="secret-code_command", required=True)
    add_parser = code_commands.add_parser(
        "add", help="ajoute un code (seule son empreinte est gardée ; jamais dans le dépôt)"
    )
    add_parser.add_argument("code")
    add_parser.add_argument(
        "item_key", help="clé d'un objet du catalogue, par exemple ball-halloween"
    )
    add_parser.add_argument(
        "--before",
        type=date.fromisoformat,
        metavar="AAAA-MM-JJ",
        help="le code ne marche plus à partir de ce jour, minuit heure de Paris (sans fin sinon)",
    )

    orgs_parser = commands.add_parser("orgs", help="rédactions")
    orgs_commands = orgs_parser.add_subparsers(dest="orgs_command", required=True)
    orgs_commands.add_parser("deleted", help="liste les rédactions supprimées")
    restore_parser = orgs_commands.add_parser(
        "restore", help="restaure une rédaction supprimée, telle qu'elle était"
    )
    restore_parser.add_argument("org_id", type=uuid.UUID, help="identifiant de la rédaction")

    commands.add_parser("seed-demo", help="crée la rédaction de démonstration (hors production)")
    commands.add_parser(
        "gen-secrets",
        help="écrit de nouveaux secrets pour deploy/.env (mot de passe PostgreSQL, clés VAPID)",
    )
    return parser


_HANDLERS: dict[tuple[str, str | None], Callable[[argparse.Namespace], None]] = {
    ("openapi", None): _openapi,
    ("clock", "set"): _clock_set,
    ("clock", "advance"): _clock_advance,
    ("clock", "show"): _clock_show,
    ("serve", None): _serve,
    ("migrate", None): _migrate,
    ("worker", None): _worker,
    ("jobs", "run"): _jobs_run,
    ("jobs", "list"): _jobs_list,
    ("coins", "grant"): _coins_grant,
    ("games", "pay-runner"): _games_pay_runner,
    ("games", "reveal-pixel"): _games_reveal_pixel,
    ("seasons", "close"): _seasons_close,
    ("secret-code", "add"): _secret_code_add,
    ("wheel", "force"): _wheel_force,
    ("orgs", "deleted"): _orgs_deleted,
    ("orgs", "restore"): _orgs_restore,
    ("seed-demo", None): _seed_demo,
    ("gen-secrets", None): _gen_secrets,
}


def main(argv: Sequence[str] | None = None) -> None:
    args = build_parser().parse_args(argv)
    handler = _HANDLERS[(args.command, getattr(args, f"{args.command}_command", None))]
    handler(args)
