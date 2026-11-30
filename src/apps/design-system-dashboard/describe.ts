/** How a finding is written into the chat. No Node-only or DOM imports. */

import { oneLine, quoted } from "../shared/untrusted.js";

export interface DescribableFinding {
	label: string;
	score: number;
	severity: string;
	details?: string;
	examples?: string[];
	locations?: Array<{ name: string; collection?: string }>;
	remediation?: { how: string; tools: string[] };
}

/** Example names from the file, each cleaned. */
export function examplesOf(f: DescribableFinding, max = 10): string[] {
	const names = f.locations?.length
		? f.locations.map((l) => (l.collection ? `${l.name} (${l.collection})` : l.name))
		: (f.examples ?? []);
	return names.slice(0, max).map((n) => oneLine(n));
}

/** A finding's details sentence, which can quote names from the file. */
export function detailsOf(f: DescribableFinding): string | undefined {
	return f.details ? oneLine(f.details, 600) : undefined;
}

export function describeFinding(category: { label: string }, f: DescribableFinding): string {
	const lines = [`"${f.label}" (${category.label}, ${f.score}/100, ${f.severity})`];
	const details = detailsOf(f);
	if (details) lines.push(`Details: ${details}`);
	const ex = examplesOf(f);
	if (ex.length) lines.push(`Examples: ${ex.map((n) => quoted(n)).join(", ")}`);
	if (f.remediation) {
		lines.push(`Suggested approach: ${f.remediation.how}`);
		if (f.remediation.tools.length) lines.push(`Tools: ${f.remediation.tools.join(", ")}`);
	}
	return lines.join("\n");
}
