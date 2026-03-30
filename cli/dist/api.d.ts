interface Config {
    baseUrl: string;
    apiKey?: string;
}
export declare function saveConfig(config: Partial<Config>): void;
export declare function getApiKey(): string | null;
export declare function getBaseUrl(): string;
export declare function listSolutions(): Promise<unknown>;
export declare function getSolution(id: string): Promise<unknown>;
export declare function triggerBuild(id: string, buildSpec?: string): Promise<unknown>;
export declare function getBuildStatus(id: string): Promise<unknown>;
export declare function cancelBuild(id: string, jobId: string): Promise<unknown>;
export declare function validateCode(id: string, repoUrl?: string): Promise<unknown>;
export declare function getCompliance(id: string): Promise<unknown>;
export declare function sendAmendments(id: string): Promise<unknown>;
export declare function createReview(id: string, previewUrl?: string): Promise<unknown>;
export declare function getLearnings(status?: string): Promise<unknown>;
export declare function activateLearning(id: string): Promise<unknown>;
export declare function extractLearnings(solutionId: string): Promise<unknown>;
export {};
