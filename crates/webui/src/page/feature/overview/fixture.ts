import type { OverviewData, OverviewRange } from "./model";

const activityByRange: Record<OverviewRange, OverviewData["activity"]> = {
    "24h": [
        { label: "00:00", requests: 42, cost: 0.84 },
        { label: "04:00", requests: 28, cost: 0.46 },
        { label: "08:00", requests: 76, cost: 1.32 },
        { label: "12:00", requests: 118, cost: 2.14 },
        { label: "16:00", requests: 92, cost: 1.76 },
        { label: "20:00", requests: 134, cost: 2.48 },
        { label: "Now", requests: 108, cost: 2.06 },
    ],
    "7d": [
        { label: "Fri", requests: 548, cost: 9.82 },
        { label: "Sat", requests: 432, cost: 7.46 },
        { label: "Sun", requests: 394, cost: 6.88 },
        { label: "Mon", requests: 716, cost: 12.54 },
        { label: "Tue", requests: 682, cost: 11.92 },
        { label: "Wed", requests: 804, cost: 14.36 },
        { label: "Thu", requests: 759, cost: 13.64 },
    ],
    "30d": [
        { label: "W1", requests: 2184, cost: 38.42 },
        { label: "W2", requests: 2476, cost: 43.16 },
        { label: "W3", requests: 2298, cost: 40.74 },
        { label: "W4", requests: 2824, cost: 49.68 },
        { label: "Now", requests: 2609, cost: 46.12 },
    ],
};

const scaleByRange: Record<OverviewRange, number> = {
    "24h": 1,
    "7d": 7.4,
    "30d": 31.2,
};

export function createOverviewFixture(
    range: OverviewRange,
    now = Date.now(),
): OverviewData {
    const scale = scaleByRange[range];
    return {
        summary: {
            requestCount: Math.round(598 * scale),
            successCount: Math.round(582 * scale),
            totalTokens: Math.round(1_284_600 * scale),
            totalCost: Number((11.06 * scale).toFixed(2)),
            requestsPerMinute:
                range === "24h" ? 0.42 : range === "7d" ? 0.44 : 0.43,
            tokensPerMinute: range === "24h" ? 892 : range === "7d" ? 918 : 901,
        },
        service: {
            throughput: 64.8,
            averageLatencyMs: 842,
            modelHealth: [
                { modelId: "gpt-5", requestCount: 284, successCount: 279 },
                {
                    modelId: "claude-sonnet-4",
                    requestCount: 196,
                    successCount: 191,
                },
                {
                    modelId: "gpt-4.1-mini",
                    requestCount: 118,
                    successCount: 112,
                },
            ],
        },
        activity: activityByRange[range],
        recentRequests: [
            {
                id: "019d31e8a57d4e47",
                modelId: "gpt-5",
                status: "completed",
                totalTokens: 4821,
                finalCost: 0.0834,
                startedAtMs: now - 46_000,
            },
            {
                id: "019d31e7fd324b8c",
                modelId: "claude-sonnet-4",
                status: "completed",
                totalTokens: 2194,
                finalCost: 0.0412,
                startedAtMs: now - 182_000,
            },
            {
                id: "019d31e691f643aa",
                modelId: "gpt-4.1-mini",
                status: "failed",
                totalTokens: 0,
                finalCost: 0,
                startedAtMs: now - 416_000,
            },
            {
                id: "019d31e5122a4cc1",
                modelId: "gpt-5",
                status: "completed",
                totalTokens: 7318,
                finalCost: 0.1286,
                startedAtMs: now - 682_000,
            },
            {
                id: "019d31e3d4104f77",
                modelId: "claude-sonnet-4",
                status: "completed",
                totalTokens: 3587,
                finalCost: 0.0678,
                startedAtMs: now - 1_024_000,
            },
        ],
    };
}
