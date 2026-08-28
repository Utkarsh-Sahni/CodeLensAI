import Anthropic from '@anthropic-ai/sdk';

console.log('API Key loaded:', process.env.ANTHROPIC_API_KEY.slice(0, 30) + '...');

const claude = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

console.log('SDK initialized');

try {
  const msg = await claude.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 100,
    messages: [
      { role: 'user', content: 'Say hello' }
    ]
  });
  
  console.log('✓ SDK works!');
  console.log('Response:', msg.content[0].text);
} catch (err) {
  console.error('✗ SDK Error:', err.message);
  console.error('Full error:', JSON.stringify(err.error, null, 2));
}
