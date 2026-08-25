export type OverviewRange = "24h" | "7d" | "30d";

export type OverviewSummary = {
    requestCount: number;
    successCount: number;
    totalTokens: number;
    totalCost: number;
    requestsPerMinute: number;
    tokensPerMinute: number;
};

export type OverviewService = {
    throughput: number;
    averageLatencyMs: number;
    modelHealth: Array<{
        modelId: string;
        requestCount: number;
        successCount: number;
    }>;
};

export type OverviewActivityPoint = {
    label: string;
    requests: number;
    cost: number;
};

export type OverviewRequest = {
    id: string;
    modelId: string;
    status: "completed" | "failed";
    totalTokens: number;
    finalCost: number;
    startedAtMs: number;
};

export type OverviewData = {
    summary: OverviewSummary;
    service: OverviewService;
    activity: OverviewActivityPoint[];
    recentRequests: OverviewRequest[];
};
