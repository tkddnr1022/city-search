import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ filename: string }> }
) {
  const { filename } = await params;
  
  // Validate filename
  if (!['reduced_acmm_data.csv', 'reduced_uscities.csv'].includes(filename)) {
    return NextResponse.json({ error: 'File not found' }, { status: 404 });
  }

  const filePath = path.join(process.cwd(), 'public', 'data', filename);
  
  try {
    const fileContent = fs.readFileSync(filePath, 'utf-8');
    const stats = fs.statSync(filePath);
    
    // Generate ETag based on file content and modification time
    const hash = crypto.createHash('md5');
    hash.update(fileContent);
    hash.update(stats.mtime.toISOString());
    const etag = `"${hash.digest('hex')}"`;
    
    // Check if client has valid cached version
    const ifNoneMatch = request.headers.get('if-none-match');
    if (ifNoneMatch === etag) {
      return new NextResponse(null, { 
        status: 304,
        headers: {
          'ETag': etag,
          'Cache-Control': 'private, must-revalidate'
        }
      });
    }
    
    // Return file with ETag
    return new NextResponse(fileContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'ETag': etag,
        'Cache-Control': 'private, must-revalidate',
        'Last-Modified': stats.mtime.toUTCString(),
      }
    });
  } catch (error) {
    console.error('Error reading file:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}