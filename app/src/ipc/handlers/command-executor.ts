import { spawn } from 'node:child_process';

/**
 * Executes a custom command script via child_process.
 * 
 * The executor is a pure function: it runs an executable in a given directory.
 * Path resolution is the responsibility of the caller (IPC handler).
 * 
 * @param executable - The command to execute (e.g., "python3 crawl.py")
 * @param args - Array of CLI arguments (e.g., ["--url", "https://example.com"])
 * @param cwd - Working directory for the command (must be an absolute path)
 * @returns Promise that resolves with stdout or rejects with stderr
 */
export async function executeCommand(
    executable: string,
    args: string[],
    cwd: string
): Promise<string> {
    return new Promise((resolve, reject) => {
        // Parse the executable to handle cases like "python3 script.py"
        const parts = executable.split(' ');
        const command = parts[0];
        const baseArgs = parts.slice(1);
        const allArgs = [...baseArgs, ...args];

        console.log(`🚀 Executing command: ${command} ${allArgs.join(' ')}`);
        console.log(`📁 Working directory: ${cwd}`);

        // Spawn the process
        const proc = spawn(command, allArgs, {
            cwd,
            shell: true, // Allow shell features like pipes, but be careful with user input
            env: { ...process.env } // Inherit environment variables
        });

        let stdout = '';
        let stderr = '';

        // Collect stdout
        proc.stdout.on('data', (data) => {
            const chunk = data.toString();
            stdout += chunk;
        });

        // Collect stderr
        proc.stderr.on('data', (data) => {
            const chunk = data.toString();
            stderr += chunk;
            console.warn(`⚠️ Command stderr: ${chunk}`);
        });

        // Handle process completion
        proc.on('close', (code) => {
            if (code === 0) {
                console.log(`✅ Command completed successfully`);
                resolve(stdout);
            } else {
                const errorMessage = stderr || `Command exited with code ${code}`;
                console.error(`❌ Command failed: ${errorMessage}`);
                reject(new Error(errorMessage));
            }
        });

        // Handle spawn errors (e.g., command not found)
        proc.on('error', (error) => {
            console.error(`❌ Failed to spawn command:`, error);
            reject(error);
        });
    });
}