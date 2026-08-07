"""Configuration package for the AI Verification Engine.

Exposes the validated runtime settings and enum helpers.
"""

from config.settings import Settings, get_settings

__all__ = ["get_settings", "Settings"]
