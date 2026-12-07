export function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, value));
}

export function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
