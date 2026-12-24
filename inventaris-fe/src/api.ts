import { clearSession, getToken, UNAUTHORIZED_EVENT } from "./auth";
import type { Category, ParsedProduct, Product, ProductInput } from "./types";

const BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:3001"
).replace(/\/+$/, "");

export interface AuthResponse {
  accessToken: string;
  user: {
    id: string;
    email: string;
  };
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const isAuthPath = path.startsWith("/auth/");
  const token = isAuthPath ? null : getToken();

  const headers: Record<string, string> = {};
  if (options?.body) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: Object.keys(headers).length > 0 ? headers : undefined,
  });

  if (!res.ok) {
    if (res.status === 401 && token) {
      const detail = "Sesi berakhir, silakan login lagi";
      clearSession();
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT, { detail }));
      throw new Error(detail);
    }

    if (res.status === 429) {
      throw new Error("Terlalu banyak permintaan, coba lagi sebentar lagi");
    }

    let message = `Error ${res.status}`;
    try {
      const body = await res.json();
      const m = body.message?.message ?? body.message;
      if (m !== undefined && m !== null) {
        message = Array.isArray(m) ? m.join(", ") : String(m);
      }
    } catch {
      // respons error bukan JSON, pakai pesan bawaan
    }
    throw new Error(message);
  }

  if (res.status === 204) return undefined as T;
  return res.json();
}

interface ProductFilter {
  search?: string;
  categoryId?: string;
  lowStock?: boolean;
}

export const api = {
  register: (email: string, password: string) =>
    request<AuthResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  login: (email: string, password: string) =>
    request<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  getCategories: () => request<Category[]>("/categories"),
  createCategory: (name: string) =>
    request<Category>("/categories", {
      method: "POST",
      body: JSON.stringify({ name }),
    }),
  deleteCategory: (id: string) =>
    request<void>(`/categories/${id}`, { method: "DELETE" }),

  getProducts: (f: ProductFilter) => {
    const params = new URLSearchParams();
    if (f.search) params.set("search", f.search);
    if (f.categoryId) params.set("categoryId", f.categoryId);
    if (f.lowStock) params.set("lowStock", "true");
    const qs = params.toString();
    return request<Product[]>(`/products${qs ? `?${qs}` : ""}`);
  },
  createProduct: (data: ProductInput) =>
    request<Product>("/products", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  updateProduct: (id: string, data: ProductInput) =>
    request<Product>(`/products/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  deleteProduct: (id: string) =>
    request<void>(`/products/${id}`, { method: "DELETE" }),

  parseProduct: (text: string) =>
    request<ParsedProduct>("/ai/parse-product", {
      method: "POST",
      body: JSON.stringify({ text }),
    }),
};

