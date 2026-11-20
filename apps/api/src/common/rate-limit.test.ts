import { describe, expect, it } from 'vitest';
import { clientKey, RateLimiter } from './rate-limit';

describe('RateLimiter', () => {
  it('lets the limit through in a window, then says how long to wait', () => {
    let now = 0;
    const limiter = new RateLimiter(2, 60_000, () => now);
    expect(limiter.take('a')).toBeNull();
    expect(limiter.take('a')).toBeNull();
    now = 15_000;
    expect(limiter.take('a')).toBe(45);
    expect(limiter.take('b')).toBeNull();
    now = 60_000;
    expect(limiter.take('a')).toBeNull();
  });

  it('counts the addresses of one IPv6 /64 once (SEC-3)', () => {
    const limiter = new RateLimiter(2, 60_000, () => 0);
    expect(limiter.takeAddress('2001:db8:1:2::1')).toBeNull();
    expect(limiter.takeAddress('2001:db8:1:2:aaaa:bbbb:cccc:dddd')).toBeNull();
    expect(limiter.takeAddress('2001:0db8:0001:0002:ffff::9')).not.toBeNull();
    expect(limiter.takeAddress('2001:db8:1:3::1')).toBeNull();
  });
});

describe('clientKey', () => {
  it('reads an IPv4 written as IPv6 as the IPv4', () => {
    expect(clientKey('::ffff:192.0.2.7')).toBe('192.0.2.7');
    expect(clientKey('0:0:0:0:0:ffff:192.0.2.7')).toBe('192.0.2.7');
    expect(clientKey('192.0.2.7')).toBe('192.0.2.7');
  });

  it('keeps only the /64 of an IPv6', () => {
    expect(clientKey('2001:db8:1:2::1')).toBe('2001:db8:1:2::/64');
    expect(clientKey('2001:DB8:0001:0002:3:4:5:6')).toBe('2001:db8:1:2::/64');
    expect(clientKey('[2001:db8::1]')).toBe('2001:db8:0:0::/64');
    expect(clientKey('fe80::1%eth0')).toBe('fe80:0:0:0::/64');
    expect(clientKey('::1')).toBe('0:0:0:0::/64');
  });

  it('leaves what is not an address as it is', () => {
    expect(clientKey('not-an-address')).toBe('not-an-address');
    expect(clientKey('1:2:3')).toBe('1:2:3');
  });
});
