"""Compatibility entry point for scripts that call the original builder."""
import subprocess
from pathlib import Path

if __name__ == '__main__':
    subprocess.run(['node', str(Path(__file__).with_name('build.mjs'))], check=True)
