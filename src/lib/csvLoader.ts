import { csvDB } from './db';
import { SearchIndexManager, SearchMethod, SearchResult } from './searchIndex';

export interface KoreanRegion {
  id: number;
  region: string;
}

export interface USCity {
  city: string;
  state: string;
}

class CSVLoader {
  private koreanRegions: KoreanRegion[] = [];
  private usCities: USCity[] = [];
  private isLoaded = false;
  private searchIndex = new SearchIndexManager();

  async loadCSVFiles(): Promise<void> {
    if (this.isLoaded) return;

    try {
      // Check metadata for ETags
      const metadataResponse = await fetch('/api/csv/metadata');
      const metadata = await metadataResponse.json();

      // Load Korean regions
      await this.loadSingleCSV(
        'reduced_acmm_data.csv',
        metadata['reduced_acmm_data.csv']?.etag,
        (content) => this.parseKoreanRegions(content)
      );

      // Load US cities
      await this.loadSingleCSV(
        'reduced_uscities.csv',
        metadata['reduced_uscities.csv']?.etag,
        (content) => this.parseUSCities(content)
      );

      this.isLoaded = true;
    } catch (error) {
      console.error('Failed to load CSV files:', error);
      throw error;
    }
  }

  private async loadSingleCSV(
    filename: string,
    currentEtag: string | undefined,
    parseFunction: (content: string) => void
  ): Promise<void> {
    // Check cached version
    const cached = await csvDB.getCachedCSV(filename);
    
    if (cached && cached.etag === currentEtag) {
      // Use cached data
      parseFunction(cached.content);
      return;
    }

    // Fetch new data
    const response = await fetch(`/api/csv/${filename}`, {
      headers: cached ? { 'If-None-Match': cached.etag } : {}
    });

    if (response.status === 304 && cached) {
      // Not modified, use cached
      parseFunction(cached.content);
      return;
    }

    if (response.ok) {
      const content = await response.text();
      const etag = response.headers.get('ETag') || '';

      // Save to cache
      await csvDB.saveCachedCSV({
        filename,
        etag,
        content,
        timestamp: Date.now()
      });

      parseFunction(content);
    }
  }

  private parseKoreanRegions(content: string): void {
    const lines = content.split('\n').filter(line => line.trim());
    this.koreanRegions = [];
    
    lines.forEach((line, index) => {
      const trimmed = line.trim();
      if (trimmed) {
        const region = {
          id: index + 1,
          region: trimmed
        };
        this.koreanRegions.push(region);
        
        // Build search index
        this.searchIndex.indexKoreanRegion(index, trimmed);
      }
    });
    
    console.log(`Loaded and indexed ${this.koreanRegions.length} Korean regions`);
  }

  private parseUSCities(content: string): void {
    const lines = content.split('\n').filter(line => line.trim());
    this.usCities = [];
    
    lines.forEach((line, index) => {
      // Remove quotes and parse "City, State" format
      const cleaned = line.replace(/"/g, '').trim();
      const lastComma = cleaned.lastIndexOf(',');
      if (lastComma !== -1) {
        const city = {
          city: cleaned.substring(0, lastComma).trim(),
          state: cleaned.substring(lastComma + 1).trim()
        };
        this.usCities.push(city);
        
        // Build search index
        this.searchIndex.indexUSCity(index, city.city, city.state);
      }
    });
    
    console.log(`Loaded and indexed ${this.usCities.length} US cities`);
  }

  searchKoreanRegions(query: string): KoreanRegion[] {
    if (!query) return this.koreanRegions.slice(0, 100);
    
    const start = performance.now();
    
    // Use indexed search
    const indices = this.searchIndex.searchKorean(query);
    const results = indices.map(i => this.koreanRegions[i]).filter(Boolean);
    
    // Fallback to linear search if no results from index
    if (results.length === 0) {
      const linearResults = this.koreanRegions.filter(item =>
        item.region.includes(query)
      );
      
      const end = performance.now();
      console.log(`Korean search (linear fallback) took ${(end - start).toFixed(2)}ms`);
      return linearResults;
    }
    
    const end = performance.now();
    console.log(`Korean search (indexed) took ${(end - start).toFixed(2)}ms`);
    return results;
  }

  searchUSCities(query: string, limit: number = 50, method: SearchMethod = SearchMethod.OPTIMIZED_SIMPLE): USCity[] {
    if (!query) return this.usCities.slice(0, limit);

    const start = performance.now();

    // Skip search for single character queries (too broad)
    if (query.length === 1) {
      const end = performance.now();
      console.log(`US cities search skipped for single char (${(end - start).toFixed(2)}ms)`);
      return [];
    }

    // Use indexed search with specified method
    const searchResult: SearchResult = this.searchIndex.searchUS(query, method, limit);
    const results = searchResult.indices.map(i => this.usCities[i]).filter(Boolean);

    const end = performance.now();
    console.log(`US cities search (${method}) took ${searchResult.executionTime.toFixed(2)}ms for ${results.length} results`);
    return results;
  }

  searchUSCitiesWithStats(query: string, limit: number = 50, method: SearchMethod = SearchMethod.OPTIMIZED_SIMPLE): { results: USCity[]; executionTime: number; method: SearchMethod } {
    if (!query) {
      return {
        results: this.usCities.slice(0, limit),
        executionTime: 0,
        method
      };
    }

    // Skip search for single character queries (too broad)
    if (query.length === 1) {
      return {
        results: [],
        executionTime: 0,
        method
      };
    }

    // Use indexed search with specified method
    const searchResult: SearchResult = this.searchIndex.searchUS(query, method, limit);
    const results = searchResult.indices.map(i => this.usCities[i]).filter(Boolean);

    return {
      results,
      executionTime: searchResult.executionTime,
      method: searchResult.method
    };
  }

  getAllKoreanRegions(): KoreanRegion[] {
    return this.koreanRegions;
  }

  getAllUSCities(): USCity[] {
    return this.usCities;
  }

  async checkForUpdates(): Promise<boolean> {
    try {
      const metadataResponse = await fetch('/api/csv/metadata');
      const metadata = await metadataResponse.json();
      
      for (const filename of ['reduced_acmm_data.csv', 'reduced_uscities.csv']) {
        const cached = await csvDB.getCachedCSV(filename);
        const currentEtag = metadata[filename]?.etag;
        
        if (!cached || cached.etag !== currentEtag) {
          return true; // Update needed
        }
      }
      
      return false; // No updates needed
    } catch (error) {
      console.error('Failed to check for updates:', error);
      return false;
    }
  }

  async clearCache(): Promise<void> {
    await csvDB.clearCache();
    this.koreanRegions = [];
    this.usCities = [];
    this.isLoaded = false;
    // Reinitialize search index
    this.searchIndex = new SearchIndexManager();
  }

  async reload(): Promise<void> {
    this.isLoaded = false;
    // Reinitialize search index
    this.searchIndex = new SearchIndexManager();
    await this.loadCSVFiles();
  }

  getSearchStats(): { koreanCount: number; usCount: number } {
    return {
      koreanCount: this.koreanRegions.length,
      usCount: this.usCities.length
    };
  }
}

export const csvLoader = new CSVLoader();