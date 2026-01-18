# Custom Commands Guide

## 📋 Overview

Custom Commands allow you to extend LLM Panel with your own slash commands. They can be written in **any language** (Python, Go, Bash, Node.js, Rust, etc.) and are executed automatically when triggered in the editor.

## 🏗️ Structure

Each command lives in its own folder under `commands/`:

```
commands/
├── crawl/
│   ├── manifest.json    (required)
│   ├── crawl.py         (your executable)
│   └── requirements.txt (optional)
└── your-command/
    ├── manifest.json
    └── script.sh
```

## 📄 Manifest Schema

The `manifest.json` file defines your command. Here's a complete example:

```json
{
  "name": "Display Name",
  "trigger": "command-trigger",
  "description": "Short description shown in the menu",
  "icon": "lucide-icon-name",
  "executable": "python3 script.py",
  "inputs": [
    {
      "key": "param-name",
      "label": "Human Readable Label",
      "type": "text",
      "required": true,
      "default": "optional-default-value"
    }
  ]
}
```

### Required Fields

- **name** (string): Display name shown in the UI and output header
- **trigger** (string): The command keyword (e.g., "crawl" for `/crawl`)
- **description** (string): Short description for the command menu
- **icon** (string): [Lucide icon](https://lucide.dev/icons/) name (e.g., "globe", "file", "git-branch")
- **executable** (string): Command to execute (e.g., "python3 script.py", "node index.js", "./binary")
- **inputs** (array): List of input parameters (can be empty)

### Input Types

Each input in the `inputs` array can have the following structure:

#### Text Input
```json
{
  "key": "url",
  "label": "URL",
  "type": "text",
  "required": true
}
```

#### Select Dropdown
```json
{
  "key": "format",
  "label": "Output Format",
  "type": "select",
  "options": ["json", "yaml", "toml"],
  "default": "json"
}
```

#### Checkbox
```json
{
  "key": "verbose",
  "label": "Verbose Output",
  "type": "checkbox",
  "default": "false"
}
```

### Input Field Properties

- **key** (string, required): Internal parameter name (becomes `--key` in CLI)
- **label** (string, required): Display label in the form
- **type** (string, required): One of: `"text"`, `"select"`, `"checkbox"`
- **required** (boolean, optional): Whether the field is mandatory (default: false)
- **default** (string, optional): Default value
- **options** (array, required for `select`): List of available options

## 🔧 Execution

When a user executes your command, it will be called with CLI arguments:

```bash
python3 script.py --param-name "value" --another-param "another-value"
```

### Working Directory

Your script is executed with its **own folder as the working directory**. This means:
- You can access local files using relative paths
- Dependencies in the same folder are accessible
- Example: `./data.json`, `./config.yaml`

### Environment

Your script inherits the application's environment variables, including:
- `PATH`
- `HOME`
- Any custom environment variables set by the user

## 📤 Output Format

**Your script MUST output Markdown to stdout.**

### Valid Output Example

```python
print("# Command Result\n")
print("This is the content that will be inserted in the editor.\n")
print("## Section Title\n")
print("- Bullet point 1")
print("- Bullet point 2")
```

### Rules

1. **Only stdout is captured** - stderr is logged but not shown to the user
2. **Exit code 0 = success** - any non-zero exit code is treated as an error
3. **Pure Markdown** - no HTML unless absolutely necessary
4. **No special formatting required** - just print your content

## ⚠️ Error Handling

If your command fails:

```python
import sys

print("Error: Something went wrong", file=sys.stderr)
sys.exit(1)
```

The user will see an error notification with your stderr message.

## 🧪 Examples

### Example 1: Simple Bash Script

**manifest.json:**
```json
{
  "name": "Git Status",
  "trigger": "git-status",
  "description": "Show git repository status",
  "icon": "git-branch",
  "executable": "./git-status.sh",
  "inputs": []
}
```

**git-status.sh:**
```bash
#!/bin/bash

echo "# Git Status"
echo ""
git status
```

Don't forget: `chmod +x git-status.sh`

### Example 2: Python Script with Input

**manifest.json:**
```json
{
  "name": "Summarize Text",
  "trigger": "summarize",
  "description": "Summarize text using OpenAI API",
  "icon": "text",
  "executable": "python3 summarize.py",
  "inputs": [
    {
      "key": "text",
      "label": "Text to Summarize",
      "type": "text",
      "required": true
    },
    {
      "key": "max-words",
      "label": "Max Words",
      "type": "text",
      "default": "100"
    }
  ]
}
```

**summarize.py:**
```python
#!/usr/bin/env python3
import argparse
import sys

def summarize(text, max_words):
    # Your summarization logic here
    summary = f"Summary of: {text[:50]}..."
    return summary

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--text', required=True)
    parser.add_argument('--max-words', default='100')
    args = parser.parse_args()
    
    try:
        result = summarize(args.text, int(args.max_words))
        print(f"# Summary\n\n{result}")
    except Exception as e:
        print(f"Error: {e}", file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    main()
```

### Example 3: Node.js Script

**manifest.json:**
```json
{
  "name": "Fetch API",
  "trigger": "fetch-api",
  "description": "Fetch data from an API endpoint",
  "icon": "cloud",
  "executable": "node fetch.js",
  "inputs": [
    {
      "key": "endpoint",
      "label": "API Endpoint",
      "type": "text",
      "required": true
    }
  ]
}
```

**fetch.js:**
```javascript
const https = require('https');

const args = process.argv.slice(2);
const endpoint = args[args.indexOf('--endpoint') + 1];

https.get(endpoint, (res) => {
  let data = '';
  res.on('data', (chunk) => { data += chunk; });
  res.on('end', () => {
    console.log('# API Response\n');
    console.log('```json');
    console.log(data);
    console.log('```');
  });
}).on('error', (err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
```

## 🚀 Getting Started

### 1. Create Your Command Folder

```bash
mkdir -p commands/my-command
cd commands/my-command
```

### 2. Create the Manifest

```bash
cat > manifest.json << 'EOF'
{
  "name": "My Command",
  "trigger": "my-command",
  "description": "What my command does",
  "icon": "terminal",
  "executable": "python3 script.py",
  "inputs": []
}
EOF
```

### 3. Create Your Script

```bash
cat > script.py << 'EOF'
#!/usr/bin/env python3
print("# My Command Output\n")
print("Hello from my custom command!")
EOF
```

### 4. Test It

Restart the application, type `/my-command` in the editor, and execute!

## 🔍 Debugging

### Check the Registry

Open DevTools (Developer > Toggle Developer Tools) and check the console. You should see:

```
✅ Loaded custom command: /my-command
```

### Test Your Script Manually

```bash
cd commands/my-command
python3 script.py --param "value"
```

Your script should output Markdown to stdout and exit with code 0.

### Common Issues

**Command doesn't appear in menu:**
- Check that `manifest.json` is valid JSON
- Ensure `trigger` and `executable` fields exist
- Restart the application

**Command fails to execute:**
- Test the script manually from the command line
- Check that the executable exists and has correct permissions
- Verify dependencies are installed

**Output not displayed:**
- Ensure you're printing to stdout, not stderr
- Check that output is valid Markdown
- Exit with code 0 on success