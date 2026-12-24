/// <reference types="astro/client" />

interface D1Result<T = unknown> {
  results?: T[];
  success: boolean;
  meta: Record<string, unknown>;
}

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = unknown>(colName?: string): Promise<T | null>;
  run<T = unknown>(): Promise<D1Result<T>>;
  all<T = unknown>(): Promise<D1Result<T>>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
}

interface R2HTTPMetadata {
  contentType?: string;
  contentLanguage?: string;
  contentDisposition?: string;
  contentEncoding?: string;
  cacheControl?: string;
  cacheExpiry?: Date;
}

type R2Range =
  | { offset?: number; length?: number }
  | { offset: number; length?: number }
  | { suffix: number };

interface R2GetOptions {
  range?: R2Range | Headers;
}

interface R2ObjectBody {
  key: string;
  size: number;
  etag: string;
  httpMetadata?: R2HTTPMetadata;
  range?: R2Range;
  body: ReadableStream<Uint8Array>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

interface R2PutOptions {
  httpMetadata?: R2HTTPMetadata;
  customMetadata?: Record<string, string>;
}

interface R2Bucket {
  get(key: string, options?: R2GetOptions): Promise<R2ObjectBody | null>;
  head?(key: string): Promise<Omit<R2ObjectBody, 'body' | 'arrayBuffer'> | null>;
  put(
    key: string,
    value: ReadableStream | ArrayBuffer | ArrayBufferView | string | Blob | null,
    options?: R2PutOptions
  ): Promise<unknown>;
  delete(keys: string | string[]): Promise<void>;
}

interface CloudflareEnv {
  DB?: D1Database;
  R2?: R2Bucket;
  ADMIN_USERNAME?: string;
  ADMIN_PASSWORD_HASH?: string;
  SESSION_SECRET?: string;
}

declare namespace App {
  interface Locals {
    runtime?: {
      env?: CloudflareEnv;
    };
    admin?: {
      username: string;
    };
  }
}
