import Anthropic from '@anthropic-ai/sdk';

console.log('ANTHROPIC_API_KEY:', process.env.ANTHROPIC_API_KEY ? 'SET' : 'NOT SET');
console.log('Key format:', process.env.ANTHROPIC_API_KEY?.slice(0, 30) + '...');

const claude = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

console.log('SDK initialized');

// Try a simple message
try {
  const msg = await claude.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 100,
    messages: [{ role: 'user', content: 'Test' }]
  });
  console.log('✓ Direct SDK call works');
} catch (err) {
  console.error('✗ Direct SDK call failed:', err.message);
}
