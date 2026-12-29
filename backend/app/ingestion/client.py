import httpx
import asyncio
import logging
import random
from typing import Optional, Dict, Any

logger = logging.getLogger("earthwatch.http_client")

USER_AGENT = "EarthWatch-GlobalHazardMonitor/1.0 (+https://github.com/earthwatch-capstone)"

async def fetch_with_retry(
    url: str,
    params: Optional[Dict[str, Any]] = None,
    headers: Optional[Dict[str, str]] = None,
    retries: int = 3,
    backoff_factor: float = 1.5,
    timeout_seconds: float = 20.0
) -> Optional[httpx.Response]:
    """
    Executes an async HTTP GET with retries, exponential backoff, and jitter.
    Gracefully catches and logs errors, never crashing the caller.
    """
    req_headers = {"User-Agent": USER_AGENT}
    if headers:
        req_headers.update(headers)
        
    timeout = httpx.Timeout(timeout_seconds, connect=8.0)
    
    async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
        for attempt in range(1, retries + 1):
            try:
                response = await client.get(url, params=params, headers=req_headers)
                if response.status_code == 200:
                    return response
                elif response.status_code in (429, 502, 503, 504):
                    logger.warning(
                        "Transient HTTP %d from %s (attempt %d/%d)",
                        response.status_code, url, attempt, retries
                    )
                else:
                    logger.error("HTTP error %d from %s: %s", response.status_code, url, response.text[:200])
                    return response # return response for explicit inspection
            except (httpx.ConnectError, httpx.ReadTimeout, httpx.ConnectTimeout) as net_err:
                logger.warning("Network timeout/error connecting to %s: %s (attempt %d/%d)", url, net_err, attempt, retries)
            except Exception as e:
                logger.error("Unexpected error fetching %s: %s", url, e)
                
            if attempt < retries:
                sleep_time = (backoff_factor ** attempt) + random.uniform(0.1, 0.5)
                await asyncio.sleep(sleep_time)
                
    logger.error("All %d retry attempts failed for %s", retries, url)
    return None
