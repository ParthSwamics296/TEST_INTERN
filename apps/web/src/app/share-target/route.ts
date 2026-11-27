import { NextRequest, NextResponse } from "next/server";
import { writeFile, mkdir } from "fs/promises";
import { join, extname, resolve } from "path";
import { existsSync } from "fs";
import { randomUUID } from "crypto";

export const dynamic = "force-dynamic";

function getUploadDirectories(): string[] {
  const dirs: string[] = [];
  if (process.env.EXPENSE_UPLOAD_DIR) dirs.push(process.env.EXPENSE_UPLOAD_DIR);
  if (process.env.EMPLOYEE_UPLOAD_DIR) dirs.push(process.env.EMPLOYEE_UPLOAD_DIR);

  // Standard development and production candidate paths matching backend expenses service
  dirs.push(
    "/var/data/rcxos/uploads/expenses",
    "/var/data/rcxos/uploads",
    "C:/RCXLight/RCXOS-data/uploads/expenses",
    "C:/RCXLight/RCXOS/uploads/expenses",
    resolve(process.cwd(), "..", "api", "uploads", "expenses"),
    resolve(process.cwd(), "..", "api", "uploads"),
    resolve(process.cwd(), "..", "..", "uploads", "expenses"),
    resolve(process.cwd(), "uploads", "expenses"),
    resolve(process.cwd(), "public", "uploads", "expenses"),
  );

  return dirs;
}

function getPublicOrigin(req: NextRequest): string {
  // Detect public external host when accessed via Tailscale, LAN IP, or reverse proxy
  const host =
    req.headers.get("x-forwarded-host") ||
    req.headers.get("host") ||
    new URL(req.url).host;

  const proto =
    req.headers.get("x-forwarded-proto") ||
    (req.headers.get("referer")?.startsWith("https") ? "https" : null) ||
    (req.url.startsWith("https") ? "https" : "http");

  return `${proto}://${host}`;
}

export async function POST(req: NextRequest) {
  const publicOrigin = getPublicOrigin(req);
  try {
    const formData = await req.formData();
    const sharedText =
      (formData.get("text") as string) ||
      (formData.get("title") as string) ||
      "";
    const files: File[] = [];

    // Search all form entries for any uploaded files (handles any field name: receipt, file, files, etc.)
    for (const [, val] of formData.entries()) {
      if (val instanceof File && val.size > 0) {
        files.push(val);
      }
    }

    const savedFilenames: string[] = [];

    if (files.length > 0) {
      const candidateBases = Array.from(
        new Set(
          [
            process.env.INTERNAL_API_URL,
            process.env.BACKEND_URL,
            "http://rcxos-api:3001",
            "http://api:3001",
            publicOrigin,
            "http://127.0.0.1:3001",
            "http://localhost:3001",
          ].filter(Boolean) as string[]
        )
      );

      const apiKey =
        process.env.API_KEY ||
        process.env.CRM_LEADS_API_KEY ||
        "rcx_dev_api_key_secret_2026";
      const cookie = req.headers.get("cookie") || "";

      for (const file of files) {
        let uploadedFilename: string | null = null;

        // 1. Primary: Forward directly to Backend API upload endpoint across all candidate URLs
        for (const base of candidateBases) {
          try {
            const uploadBody = new FormData();
            uploadBody.append("file", file, file.name || "receipt.jpg");

            const headers: Record<string, string> = {
              "x-api-key": apiKey,
            };
            if (cookie) headers["cookie"] = cookie;

            const apiRes = await fetch(`${base}/api/expenses/upload-receipt`, {
              method: "POST",
              headers,
              body: uploadBody,
            });

            if (apiRes.ok) {
              const data = await apiRes.json();
              if (data.filename) {
                uploadedFilename = data.filename;
                break; // Upload succeeded!
              }
            } else {
              console.warn(
                `[Share-Target] Upload to ${base} returned status:`,
                apiRes.status,
                await apiRes.text().catch(() => "")
              );
            }
          } catch (apiErr: any) {
            console.warn(`[Share-Target] Upload to ${base} failed:`, apiErr?.message || apiErr);
          }
        }

        // 2. Secondary fallback: Save directly to candidate storage directories on disk
        if (!uploadedFilename) {
          const candidateDirs = getUploadDirectories();
          let targetDir = candidateDirs.find((d) => existsSync(d));
          if (!targetDir) {
            targetDir = candidateDirs[0];
            await mkdir(targetDir, { recursive: true }).catch(() => {});
          }

          const ext =
            extname(file.name) ||
            (file.type === "application/pdf" ? ".pdf" : ".jpg");
          const filename = `${randomUUID()}${ext}`;
          const filePath = join(targetDir, filename);

          const arrayBuffer = await file.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);
          await writeFile(filePath, buffer);

          // Duplicate to other existing candidate directories if present to guarantee backend accessibility
          for (const otherDir of candidateDirs) {
            if (otherDir !== targetDir && existsSync(otherDir)) {
              try {
                await writeFile(join(otherDir, filename), buffer);
              } catch {
                // ignore
              }
            }
          }

          uploadedFilename = filename;
        }

        if (uploadedFilename) {
          savedFilenames.push(uploadedFilename);
        }
      }
    }

    // Build redirect URL using HTTP 303 (See Other) preserving the user's public domain (Tailscale / LAN / Domain)
    const redirectUrl = new URL("/app/expenses", publicOrigin);
    redirectUrl.searchParams.set("from_share", "true");

    if (savedFilenames.length > 0) {
      redirectUrl.searchParams.set("sharedReceipt", savedFilenames.join(","));
    }
    if (sharedText.trim()) {
      redirectUrl.searchParams.set("share_text", sharedText.trim().slice(0, 300));
    }

    return NextResponse.redirect(redirectUrl, { status: 303 });
  } catch (err) {
    console.error("Error processing Web Share Target upload:", err);
    return NextResponse.redirect(new URL("/app/expenses", publicOrigin), {
      status: 303,
    });
  }
}

export async function GET(req: NextRequest) {
  return NextResponse.redirect(new URL("/app/expenses", getPublicOrigin(req)), {
    status: 302,
  });
}

