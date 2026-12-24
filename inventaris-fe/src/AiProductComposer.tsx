import { useState } from "react";
import type { FormEvent } from "react";
import { api } from "./api";
import type { ParsedProduct } from "./types";

interface AiProductComposerProps {
  onParsed: (draft: ParsedProduct) => void;
}

export function AiProductComposer({ onParsed }: AiProductComposerProps) {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (trimmed.length < 3 || loading) return;

    setError("");
    setLoading(true);
    try {
      const draft = await api.parseProduct(trimmed);
      onParsed(draft);
      setText("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memproses teks dengan layanan AI",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card">
      <form className="ai-composer" onSubmit={handleSubmit}>
        <label htmlFor="ai-product-text">
          <strong>Buat Produk dari Bahasa Natural (AI)</strong>
        </label>
        <textarea
          id="ai-product-text"
          rows={3}
          value={text}
          disabled={loading}
          placeholder="Contoh: Tambah Indomie Goreng stok 50 harga 3500 kategori makanan, sku IND-001, stok minimum 10"
          onChange={(e) => setText(e.target.value)}
        />
        {error && (
          <div className="error" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")}>
              ×
            </button>
          </div>
        )}
        <div className="row">
          <button type="submit" disabled={loading || text.trim().length < 3}>
            {loading ? "Memproses..." : "Isi Form dengan AI"}
          </button>
        </div>
      </form>
    </section>
  );
}
