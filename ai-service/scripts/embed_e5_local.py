"""Encode the eval corpus locally with the official full-precision E5 ONNX model."""
import hashlib
import json
import sys
from pathlib import Path

import httpx
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

REVISION = "614241f622f53c4eeff9890bdc4f31cfecc418b3"
CHECKSUMS = {
    "onnx/model.onnx": "ca456c06b3a9505ddfd9131408916dd79290368331e7d76bb621f1cba6bc8665",
    "tokenizer.json": "0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39",
}


def asset(name):
    cache = Path(__file__).resolve().parents[2] / ".runtime" / "e5" / REVISION
    cache.mkdir(parents=True, exist_ok=True)
    path = cache / Path(name).name
    if not path.exists():
        temporary = path.with_suffix(".partial")
        url = f"https://huggingface.co/intfloat/multilingual-e5-small/resolve/{REVISION}/{name}"
        with httpx.stream("GET", url, follow_redirects=True, timeout=120) as response:
            response.raise_for_status()
            with temporary.open("wb") as handle:
                for block in response.iter_bytes(1024 * 1024):
                    handle.write(block)
        with temporary.open("rb") as handle:
            if hashlib.file_digest(handle, "sha256").hexdigest() != CHECKSUMS[name]:
                raise ValueError(f"Sai mã SHA-256 của {name}")
        temporary.replace(path)
    else:
        with path.open("rb") as handle:
            if hashlib.file_digest(handle, "sha256").hexdigest() != CHECKSUMS[name]:
                raise ValueError(f"Sai mã SHA-256 của {name}")
    return path


def main():
    input_path, output_path = map(Path, sys.argv[1:3])
    data = json.loads(input_path.read_text(encoding="utf-8"))
    tokenizer = Tokenizer.from_file(str(asset("tokenizer.json")))
    tokenizer.enable_truncation(max_length=512)
    tokenizer.enable_padding(pad_id=tokenizer.token_to_id("<pad>"), pad_token="<pad>")
    options = ort.SessionOptions()
    options.intra_op_num_threads = 4
    session = ort.InferenceSession(str(asset("onnx/model.onnx")), options, providers=["CPUExecutionProvider"])
    def encode(values, prefix):
        vectors = []
        for offset in range(0, len(values), 8):
            batch = tokenizer.encode_batch([prefix + text for text in values[offset:offset + 8]])
            ids = np.array([tokens.ids for tokens in batch], dtype=np.int64)
            mask = np.array([tokens.attention_mask for tokens in batch], dtype=np.int64)
            inputs = {"input_ids": ids, "attention_mask": mask, "token_type_ids": np.zeros_like(ids)}
            hidden = session.run(None, {item.name: inputs[item.name] for item in session.get_inputs()})[0]
            pooled = (hidden * mask[:, :, None]).sum(axis=1) / mask.sum(axis=1, keepdims=True)
            vectors.extend(pooled / np.linalg.norm(pooled, axis=1, keepdims=True))
        result = np.asarray(vectors, dtype=np.float32)
        if result.shape != (len(values), 384) or not np.isfinite(result).all():
            raise ValueError("Vector E5 không hợp lệ")
        return result
    np.savez_compressed(output_path, documents=encode(data["documents"], "passage: "),
                        queries=encode(data["questions"], "query: "))


if __name__ == "__main__":
    main()
