"""Optional settings used by model-comparison tools."""

from pydantic import SecretStr
from pydantic_settings import SettingsConfigDict

from rag_app.config import ROOT, Settings


class BenchmarkSettings(Settings):
    model_config = SettingsConfigDict(env_file=(ROOT / ".env", ROOT / ".env.benchmark"))

    groq_api_key: SecretStr = SecretStr("")
    groq_base_url: str = "https://api.groq.com/openai/v1"
    groq_model: str = "qwen/qwen3.8-27b"
