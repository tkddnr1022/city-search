'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { csvLoader, KoreanRegion, USCity } from '@/lib/csvLoader';
import { useDebounce } from '@/hooks/useDebounce';
import { VirtualList } from './VirtualList';
import { SearchMethod } from '@/lib/searchIndex';

export default function SearchInterface() {
  const [koreanQuery, setKoreanQuery] = useState('');
  const [usQuery, setUsQuery] = useState('');
  const [koreanResults, setKoreanResults] = useState<KoreanRegion[]>([]);
  const [usResults, setUsResults] = useState<USCity[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchTime, setSearchTime] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState(false);

  // New states for search configuration
  const [searchMethod, setSearchMethod] = useState<SearchMethod>(SearchMethod.OPTIMIZED_SIMPLE);
  const [useDebounceEnabled, setUseDebounceEnabled] = useState(true);
  const [debounceDelay, setDebounceDelay] = useState(200);
  const [showPerformanceStats, setShowPerformanceStats] = useState(true);
  const [searchStats, setSearchStats] = useState<{
    totalSearches: number;
    avgTime: number;
    minTime: number;
    maxTime: number;
  }>({
    totalSearches: 0,
    avgTime: 0,
    minTime: Infinity,
    maxTime: 0
  });

  // Initial load
  useEffect(() => {
    loadData();
    checkForUpdates();
  }, []);

  const loadData = async () => {
    try {
      setIsLoading(true);
      setError(null);
      await csvLoader.loadCSVFiles();
      setLastUpdated(new Date());

      // Show all data initially
      setKoreanResults(csvLoader.getAllKoreanRegions().slice(0, 50));
      setUsResults(csvLoader.getAllUSCities().slice(0, 50));
    } catch (err) {
      setError('데이터 로드 실패: ' + (err as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  const checkForUpdates = async () => {
    const hasUpdates = await csvLoader.checkForUpdates();
    setUpdateAvailable(hasUpdates);
  };

  const handleUpdate = async () => {
    await csvLoader.clearCache();
    await loadData();
    setUpdateAvailable(false);
  };

  // Conditionally apply debounce based on setting
  const debouncedKoreanQuery = useDebounce(koreanQuery, useDebounceEnabled ? debounceDelay : 0);
  const debouncedUsQuery = useDebounce(usQuery, useDebounceEnabled ? debounceDelay : 0);

  // Update search stats
  const updateSearchStats = (time: number) => {
    setSearchStats(prev => {
      const newTotal = prev.totalSearches + 1;
      const newAvg = (prev.avgTime * prev.totalSearches + time) / newTotal;
      return {
        totalSearches: newTotal,
        avgTime: newAvg,
        minTime: Math.min(prev.minTime, time),
        maxTime: Math.max(prev.maxTime, time)
      };
    });
  };

  // Process US search with selected method
  useEffect(() => {
    if (!debouncedUsQuery) {
      setUsResults(csvLoader.getAllUSCities().slice(0, 50));
      setSearchTime(null);
      return;
    }

    setIsSearching(true);
    const start = performance.now();

    // Use requestAnimationFrame to avoid blocking UI
    requestAnimationFrame(() => {
      const results = csvLoader.searchUSCities(debouncedUsQuery, 100, searchMethod);
      const elapsed = performance.now() - start;

      setUsResults(results);
      setSearchTime(elapsed);
      updateSearchStats(elapsed);
      setIsSearching(false);
    });
  }, [debouncedUsQuery, searchMethod]);

  // Process Korean search
  useEffect(() => {
    if (!debouncedKoreanQuery) {
      setKoreanResults(csvLoader.getAllKoreanRegions().slice(0, 50));
      return;
    }

    const results = csvLoader.searchKoreanRegions(debouncedKoreanQuery);
    setKoreanResults(results);
  }, [debouncedKoreanQuery]);

  // Reset stats when search method changes
  useEffect(() => {
    setSearchStats({
      totalSearches: 0,
      avgTime: 0,
      minTime: Infinity,
      maxTime: 0
    });
  }, [searchMethod]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
          <p className="text-gray-600">데이터 로딩 중...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center text-red-500">
          <p>{error}</p>
          <button
            onClick={loadData}
            className="mt-4 px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
          >
            다시 시도
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto p-6">
      <div className="mb-6">
        <h1 className="text-3xl font-bold mb-4">온디바이스 지역 검색 시스템</h1>
        <div className="flex items-center gap-4 text-sm text-gray-600">
          {lastUpdated && (
            <p>마지막 업데이트: {lastUpdated.toLocaleString('ko-KR')}</p>
          )}
          {updateAvailable && (
            <button
              onClick={handleUpdate}
              className="px-3 py-1 bg-yellow-500 text-white rounded hover:bg-yellow-600"
            >
              업데이트 가능
            </button>
          )}
          <button
            onClick={checkForUpdates}
            className="px-3 py-1 bg-gray-500 text-white rounded hover:bg-gray-600"
          >
            업데이트 확인
          </button>
        </div>
      </div>

      {/* Search Configuration Panel */}
      <div className="mb-6 p-4 bg-gray-50 rounded-lg">
        <h3 className="text-lg font-semibold mb-3">검색 설정</h3>
        <div className="grid md:grid-cols-3 gap-4">
          {/* Search Method Selection */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              검색 방식
            </label>
            <select
              value={searchMethod}
              onChange={(e) => setSearchMethod(e.target.value as SearchMethod)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value={SearchMethod.OPTIMIZED_SIMPLE}>최적화 단순 (권장)</option>
              <option value={SearchMethod.SIMPLE}>단순 검색</option>
              <option value={SearchMethod.OPTIMIZED}>최적화 검색</option>
              <option value={SearchMethod.PRIORITY}>우선순위 검색</option>
            </select>
            <p className="text-xs text-gray-500 mt-1">
              {searchMethod === SearchMethod.OPTIMIZED_SIMPLE && '가장 빠른 검색 (미리 계산된 소문자)'}
              {searchMethod === SearchMethod.SIMPLE && '매번 소문자 변환'}
              {searchMethod === SearchMethod.OPTIMIZED && '최적화된 단일 패스'}
              {searchMethod === SearchMethod.PRIORITY && '정확도 우선 (느림)'}
            </p>
          </div>

          {/* Debounce Settings */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Debounce 설정
            </label>
            <div className="flex items-center space-x-3">
              <label className="flex items-center">
                <input
                  type="checkbox"
                  checked={useDebounceEnabled}
                  onChange={(e) => setUseDebounceEnabled(e.target.checked)}
                  className="mr-2"
                />
                <span className="text-sm">활성화</span>
              </label>
              {useDebounceEnabled && (
                <input
                  type="number"
                  value={debounceDelay}
                  onChange={(e) => setDebounceDelay(Number(e.target.value))}
                  min="0"
                  max="1000"
                  step="50"
                  className="w-20 px-2 py-1 border rounded"
                />
              )}
              {useDebounceEnabled && <span className="text-sm text-gray-500">ms</span>}
            </div>
            <p className="text-xs text-gray-500 mt-1">
              {useDebounceEnabled ? `입력 후 ${debounceDelay}ms 대기` : '즉시 검색 (성능 주의)'}
            </p>
          </div>

          {/* Performance Display Toggle */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              성능 표시
            </label>
            <label className="flex items-center">
              <input
                type="checkbox"
                checked={showPerformanceStats}
                onChange={(e) => setShowPerformanceStats(e.target.checked)}
                className="mr-2"
              />
              <span className="text-sm">성능 통계 표시</span>
            </label>
            {showPerformanceStats && searchStats.totalSearches > 0 && (
              <div className="text-xs text-gray-500 mt-1">
                평균: {searchStats.avgTime.toFixed(2)}ms
              </div>
            )}
          </div>
        </div>

        {/* Performance Statistics */}
        {showPerformanceStats && searchStats.totalSearches > 0 && (
          <div className="mt-4 p-3 bg-white rounded border">
            <h4 className="text-sm font-semibold mb-2">성능 통계 ({searchMethod})</h4>
            <div className="grid grid-cols-4 gap-2 text-sm">
              <div>
                <span className="text-gray-500">검색 횟수:</span>
                <span className="ml-2 font-medium">{searchStats.totalSearches}</span>
              </div>
              <div>
                <span className="text-gray-500">평균:</span>
                <span className="ml-2 font-medium">{searchStats.avgTime.toFixed(2)}ms</span>
              </div>
              <div>
                <span className="text-gray-500">최소:</span>
                <span className="ml-2 font-medium">
                  {searchStats.minTime === Infinity ? '-' : `${searchStats.minTime.toFixed(2)}ms`}
                </span>
              </div>
              <div>
                <span className="text-gray-500">최대:</span>
                <span className="ml-2 font-medium">{searchStats.maxTime.toFixed(2)}ms</span>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Korean Regions Search */}
        <div className="border rounded-lg p-4">
          <h2 className="text-xl font-semibold mb-4">한국 지역 검색</h2>
          <input
            type="text"
            value={koreanQuery}
            onChange={(e) => setKoreanQuery(e.target.value)}
            placeholder="지역명 검색..."
            className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 mb-4"
          />
          <div className="text-sm text-gray-500 mb-2">
            {koreanResults.length}개 결과
          </div>
          <div className="max-h-96 overflow-y-auto border rounded">
            {koreanResults.length > 0 ? (
              <div className="divide-y">
                {koreanResults.map((region) => (
                  <div key={region.id} className="p-2 hover:bg-gray-50">
                    <span className="text-gray-500 mr-2">#{region.id}</span>
                    <span>{region.region}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="p-4 text-center text-gray-500">결과 없음</p>
            )}
          </div>
        </div>

        {/* US Cities Search */}
        <div className="border rounded-lg p-4">
          <h2 className="text-xl font-semibold mb-4">미국 도시 검색</h2>
          <input
            type="text"
            value={usQuery}
            onChange={(e) => setUsQuery(e.target.value)}
            placeholder="도시 또는 주 검색..."
            className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 mb-4"
          />
          <div className="text-sm text-gray-500 mb-2 flex justify-between">
            <span>
              {isSearching ? '검색 중...' : `${usResults.length}개 결과`}
              {usQuery.length === 1 && ' (2글자 이상 입력)'}
            </span>
            {searchTime !== null && showPerformanceStats && (
              <span className="text-xs">
                {searchTime.toFixed(1)}ms
                {!useDebounceEnabled && <span className="text-orange-500 ml-1">(No debounce)</span>}
              </span>
            )}
          </div>
          <div className="border rounded">
            {usResults.length > 0 ? (
              <VirtualList
                items={usResults}
                height={384}
                itemHeight={40}
                renderItem={(city, index) => (
                  <div className="p-2 hover:bg-gray-50 border-b">
                    <span className="font-medium">{city.city}</span>
                    <span className="text-gray-500 ml-2">({city.state})</span>
                  </div>
                )}
              />
            ) : (
              <p className="p-4 text-center text-gray-500">
                {usQuery.length === 1 ? '2글자 이상 입력해주세요' : '결과 없음'}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="mt-6 p-4 bg-gray-100 rounded-lg text-sm text-gray-600">
        <p className="font-semibold mb-2">온디바이스 검색 정보:</p>
        <ul className="list-disc list-inside space-y-1">
          <li>모든 데이터는 브라우저의 IndexedDB에 캐시됩니다</li>
          <li>검색은 서버 요청 없이 로컬에서 처리됩니다</li>
          <li>현재 검색 방식: <strong>{searchMethod}</strong></li>
          <li>Debounce: <strong>{useDebounceEnabled ? `${debounceDelay}ms` : '비활성화'}</strong></li>
          <li>초기 로드 후 오프라인에서도 검색 가능합니다</li>
        </ul>
      </div>

      {/* Footer Links */}
      <div className="mt-8 pt-6 border-t text-center text-sm text-gray-500">
        <p>
          US cities data sourced from{' '}
          <a
            href="https://simplemaps.com/data/us-cities"
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-600 hover:text-blue-800 underline"
          >
            SimpleMaps
          </a>
          {' • '}
          <a
            href="https://github.com/tkddnr1022/city-search"
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-600 hover:text-blue-800 underline"
          >
            GitHub Repository
          </a>
        </p>
      </div>
    </div>
  );
}