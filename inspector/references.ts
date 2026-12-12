export type ThreadDestination = { channel: string; thread: string; message?: string }

export function threadPath({ channel, thread, message }: ThreadDestination) {
  const query = new URLSearchParams({ thread })
  if (message) query.set('message', message)
  return `/c/${channel}?${query}`
}

// Board can read a whole thread by any message ID in it, including a reply.
export function boardReference({ channel, thread, message }: ThreadDestination) {
  return `#${channel} · ${message ? 'message ' + message : 'thread ' + thread}`
}
