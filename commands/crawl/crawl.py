#!/usr/bin/env python3
"""
Web Crawler Command for LLM Panel
Fetches a webpage and converts it to Markdown format.

Usage: python3 crawl.py --url <URL> [--depth <DEPTH>] [--include-images <true|false>]
"""
import argparse
import sys

try:
    import requests
    from markdownify import markdownify
except ImportError:
    print("Error: Required dependencies not installed.", file=sys.stderr)
    print("Please run: pip install -r requirements.txt", file=sys.stderr)
    sys.exit(1)


def crawl_page(url: str, include_images: bool = False) -> str:
    """
    Fetch a webpage and convert it to Markdown.
    
    Args:
        url: The URL to crawl
        include_images: Whether to include image tags in the output
    
    Returns:
        Markdown representation of the page
    """
    try:
        # Fetch the page
        response = requests.get(url, timeout=10, headers={
            'User-Agent': 'LLM-Panel-Crawler/1.0'
        })
        response.raise_for_status()
        
        # Convert HTML to Markdown (simple mode)
        markdown = markdownify(
            response.text,
            heading_style="ATX",
            bullets="-",
            strip=['script', 'style', 'nav', 'footer']
        )
        
        # Remove image tags if not requested
        if not include_images:
            lines = markdown.split('\n')
            markdown = '\n'.join(line for line in lines if not line.strip().startswith('!['))
        
        return markdown.strip()
    
    except requests.exceptions.Timeout:
        raise Exception(f"Timeout while fetching {url}")
    except requests.exceptions.ConnectionError:
        raise Exception(f"Connection error while fetching {url}")
    except requests.exceptions.HTTPError as e:
        raise Exception(f"HTTP error {e.response.status_code} while fetching {url}")
    except Exception as e:
        raise Exception(f"Failed to crawl {url}: {str(e)}")


def main():
    parser = argparse.ArgumentParser(
        description='Crawl a webpage and output Markdown'
    )
    parser.add_argument(
        '--url',
        required=True,
        help='URL to crawl'
    )
    parser.add_argument(
        '--depth',
        default='1',
        help='Crawl depth (not implemented yet, reserved for future use)'
    )
    parser.add_argument(
        '--include-images',
        default='false',
        help='Include image tags in output (true/false)'
    )
    
    args = parser.parse_args()
    
    try:
        # Convert string boolean to actual boolean
        include_images = args.include_images.lower() == 'true'
        
        # Crawl the page
        markdown = crawl_page(args.url, include_images)
        
        # Output with a header
        print(f"# Crawled: {args.url}\n")
        print(markdown)
        
    except Exception as e:
        print(f"Error: {str(e)}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()