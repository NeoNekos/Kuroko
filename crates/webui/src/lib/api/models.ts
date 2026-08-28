import { requestEmpty, requestJson } from "./client";

export interface Model {
    id: number;
    logical_model_id: string;
    display_name: string;
    description: string;
    vendor: string;
    icon: string;
    enabled: boolean;
    input_price_per_mtok: number;
    output_price_per_mtok: number;
    cache_write_price_per_mtok: number;
    cache_read_price_per_mtok: number;
    image_price_per_mtok: number;
    created_at_ms: number;
    updated_at_ms: number;
}

export interface ModelCollection {
    items: Model[];
}

export interface ModelInput {
    logical_model_id: string;
    display_name?: string;
    description?: string;
    vendor?: string;
    icon?: string;
    enabled?: boolean;
    input_price_per_mtok?: number;
    output_price_per_mtok?: number;
    cache_write_price_per_mtok?: number;
    cache_read_price_per_mtok?: number;
    image_price_per_mtok?: number;
}

export function listModels(signal?: AbortSignal): Promise<ModelCollection> {
    return requestJson<ModelCollection>("/api/v1/models", {
        method: "GET",
        signal,
    });
}

export function createModel(
    input: ModelInput,
    signal?: AbortSignal,
): Promise<Model> {
    return requestJson<Model>("/api/v1/models", {
        method: "POST",
        body: input,
        signal,
    });
}

export function updateModel(
    id: number,
    input: Partial<ModelInput>,
    signal?: AbortSignal,
): Promise<Model> {
    return requestJson<Model>(`/api/v1/models/${id}`, {
        method: "PATCH",
        body: input,
        signal,
    });
}

export function deleteModel(id: number, signal?: AbortSignal): Promise<void> {
    return requestEmpty(`/api/v1/models/${id}`, {
        method: "DELETE",
        signal,
    });
}
