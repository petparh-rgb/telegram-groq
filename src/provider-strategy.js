
// Strategy pattern for AI providers
export class ProviderStrategy {
  constructor() {
    this.providers = [];
  }
  
  add(name, fn, priority = 0) {
    this.providers.push({ name, fn, priority });
    this.providers.sort((a, b) => b.priority - a.priority);
  }
  
  async execute(params) {
    for (const p of this.providers) {
      try {
        const result = await p.fn(params);
        if (result) return { result, provider: p.name };
      } catch (e) {
        console.log(`Provider ${p.name} failed:`, e.message);
      }
    }
    throw new Error("All providers failed");
  }
}
