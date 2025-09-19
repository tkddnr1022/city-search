/**
 * Search method types
 */
export enum SearchMethod {
  PRIORITY = 'priority',        // Original priority-based search
  OPTIMIZED = 'optimized',      // Simple optimized search
  SIMPLE = 'simple',            // Simple search with on-the-fly lowercase
  OPTIMIZED_SIMPLE = 'optimized_simple' // Pre-computed lowercase
}

/**
 * Search result with performance metrics
 */
export interface SearchResult {
  indices: number[];
  executionTime: number; // in milliseconds
  method: SearchMethod;
}

/**
 * Priority-based US city search (original implementation)
 */
export class USCitySearchIndex {
  private cities: Array<{ original: string; lower: string; index: number }> = [];
  private citiesOriginal: string[] = [];
  private citiesLower: string[] = [];

  addCity(index: number, city: string, state: string): void {
    const combined = `${city}, ${state}`;
    this.cities.push({
      original: combined,
      lower: combined.toLowerCase(),
      index
    });
    this.citiesOriginal.push(combined);
    this.citiesLower.push(combined.toLowerCase());
  }

  /**
   * Priority-based search (original method)
   */
  searchWithPriority(query: string, limit: number = 50): number[] {
    const lowerQuery = query.toLowerCase();
    const results: number[] = [];
    const exactMatches: number[] = [];
    const startMatches: number[] = [];
    const containsMatches: number[] = [];

    // Prioritize results by match quality
    for (const city of this.cities) {
      if (results.length >= limit) break;

      const cityLower = city.lower;

      // Exact match (highest priority)
      if (cityLower === lowerQuery) {
        exactMatches.push(city.index);
      }
      // Starts with query (high priority)
      else if (cityLower.startsWith(lowerQuery)) {
        startMatches.push(city.index);
      }
      // Contains query (lower priority)
      else if (cityLower.includes(lowerQuery)) {
        containsMatches.push(city.index);
      }

      // Early exit if we have enough results
      if (exactMatches.length + startMatches.length >= limit) {
        break;
      }
    }

    // Combine results in priority order
    results.push(...exactMatches);
    if (results.length < limit) {
      results.push(...startMatches.slice(0, limit - results.length));
    }
    if (results.length < limit) {
      results.push(...containsMatches.slice(0, limit - results.length));
    }

    return results.slice(0, limit);
  }

  /**
   * Optimized search (single pass, no priority)
   */
  searchOptimized(query: string, limit: number = 50): number[] {
    const lowerQuery = query.toLowerCase();
    const results: number[] = [];

    for (let i = 0; i < this.citiesLower.length; i++) {
      if (this.citiesLower[i].includes(lowerQuery)) {
        results.push(i);
        if (results.length >= limit) {
          break;
        }
      }
    }

    return results;
  }

  /**
   * Simple search (with on-the-fly lowercase conversion)
   */
  searchSimple(query: string, limit: number = 50): number[] {
    const lowerQuery = query.toLowerCase();
    const results: number[] = [];

    for (let i = 0; i < this.citiesOriginal.length; i++) {
      if (this.citiesOriginal[i].toLowerCase().includes(lowerQuery)) {
        results.push(i);
        if (results.length >= limit) {
          break;
        }
      }
    }

    return results;
  }

  /**
   * Optimized simple search (pre-computed lowercase)
   */
  searchOptimizedSimple(query: string, limit: number = 50): number[] {
    const lowerQuery = query.toLowerCase();
    const results: number[] = [];

    for (let i = 0; i < this.citiesLower.length; i++) {
      if (this.citiesLower[i].includes(lowerQuery)) {
        results.push(i);
        if (results.length >= limit) {
          break;
        }
      }
    }

    return results;
  }

  /**
   * Unified search method with performance tracking
   */
  search(query: string, method: SearchMethod = SearchMethod.OPTIMIZED_SIMPLE, limit: number = 50): SearchResult {
    const startTime = performance.now();
    let indices: number[] = [];

    switch (method) {
      case SearchMethod.PRIORITY:
        indices = this.searchWithPriority(query, limit);
        break;
      case SearchMethod.OPTIMIZED:
        indices = this.searchOptimized(query, limit);
        break;
      case SearchMethod.SIMPLE:
        indices = this.searchSimple(query, limit);
        break;
      case SearchMethod.OPTIMIZED_SIMPLE:
      default:
        indices = this.searchOptimizedSimple(query, limit);
        break;
    }

    const executionTime = performance.now() - startTime;

    return {
      indices,
      executionTime,
      method
    };
  }
}

/**
 * Korean text indexing with Trie for prefix search
 */
class TrieNode {
  children: Map<string, TrieNode> = new Map();
  indices: number[] = [];
}

export class KoreanIndexer {
  private trie: TrieNode = new TrieNode();
  private regions: Array<{ text: string; index: number }> = [];

  addText(index: number, text: string): void {
    this.regions.push({ text, index });

    // Add to trie for prefix search
    let node = this.trie;
    for (const char of text) {
      if (!node.children.has(char)) {
        node.children.set(char, new TrieNode());
      }
      node = node.children.get(char)!;
      node.indices.push(index);
    }
  }

  search(query: string): number[] {
    // Try prefix search first
    let node = this.trie;
    for (const char of query) {
      if (!node.children.has(char)) {
        // Fallback to substring search
        return this.substringSearch(query);
      }
      node = node.children.get(char)!;
    }

    // Return unique indices from prefix search
    return [...new Set(node.indices)];
  }

  private substringSearch(query: string): number[] {
    const results: number[] = [];
    for (const region of this.regions) {
      if (region.text.includes(query)) {
        results.push(region.index);
      }
    }
    return results;
  }
}

/**
 * Combined search index manager with multiple search methods
 */
export class SearchIndexManager {
  private koreanIndexer = new KoreanIndexer();
  private usIndexer = new USCitySearchIndex();

  indexKoreanRegion(index: number, region: string): void {
    this.koreanIndexer.addText(index, region);
  }

  indexUSCity(index: number, city: string, state: string): void {
    this.usIndexer.addCity(index, city, state);
  }

  searchKorean(query: string): number[] {
    return this.koreanIndexer.search(query);
  }

  searchUS(query: string, method: SearchMethod = SearchMethod.OPTIMIZED_SIMPLE, limit: number = 50): SearchResult {
    return this.usIndexer.search(query, method, limit);
  }
}