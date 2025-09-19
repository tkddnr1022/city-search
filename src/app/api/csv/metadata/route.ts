import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export async function GET() {
  const files = ['reduced_acmm_data.csv', 'reduced_uscities.csv'];
  const metadata: Record<string, any> = {};

  for (const filename of files) {
    const filePath = path.join(process.cwd(), 'public', 'data', filename);
    
    try {
      const fileContent = fs.readFileSync(filePath, 'utf-8');
      const stats = fs.statSync(filePath);
      
      // Generate ETag
      const hash = crypto.createHash('md5');
      hash.update(fileContent);
      hash.update(stats.mtime.toISOString());
      const etag = `"${hash.digest('hex')}"`;
      
      metadata[filename] = {
        etag,
        lastModified: stats.mtime.toISOString(),
        size: stats.size
      };
    } catch (error) {
      console.error(`Error reading ${filename}:`, error);
    }
  }

  return NextResponse.json(metadata, {
    headers: {
      'Cache-Control': 'no-cache'
    }
  });
}