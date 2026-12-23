"""Capture installed direct dependencies from the currently working virtual environment."""
from importlib.metadata import version, PackageNotFoundError
from pathlib import Path

PACKAGES = (
    "fastapi",
    "uvicorn",
    "python-multipart",
    "pypdf",
    "httpx",
    "python-dotenv",
    "pydantic",
    "pg8000",
    "PyJWT",
)

def main():
    try:
        requirements = [f"{name}=={version(name)}" for name in PACKAGES]
    except PackageNotFoundError as error:
        print(f"Missing installed dependency: {error.name}. Use the same virtual environment as the backend.")
        return 1
    target = Path(__file__).resolve().with_name("requirements.txt")
    target.write_text("\n".join(requirements) + "\n", encoding="ascii")
    print("Created backend/requirements.txt from the current working environment.")
    for requirement in requirements:
        print(requirement)
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
