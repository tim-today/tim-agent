package session

import "sync"

// RingBuffer 线程安全的环形缓冲区，支持基于全局字节游标(seq)的断线增量续传
type RingBuffer struct {
	mu         sync.RWMutex
	buf        []byte
	size       int
	start      int
	length     int
	totalBytes uint64 // 累计写入总字节数，用于增量断点续传
}

func NewRingBuffer(size int) *RingBuffer {
	if size <= 0 {
		size = 1024 * 512 // 默认 512KB
	}
	return &RingBuffer{
		buf:  make([]byte, size),
		size: size,
	}
}

func (r *RingBuffer) Write(p []byte) (n int, err error) {
	r.mu.Lock()
	defer r.mu.Unlock()

	n = len(p)
	if n == 0 {
		return 0, nil
	}

	r.totalBytes += uint64(n)

	// 如果单次写入超过缓冲区总容量，只保留最近的后半段
	if n >= r.size {
		p = p[n-r.size:]
		copy(r.buf, p)
		r.start = 0
		r.length = r.size
		return n, nil
	}

	// 环形写入
	for _, b := range p {
		pos := (r.start + r.length) % r.size
		r.buf[pos] = b
		if r.length < r.size {
			r.length++
		} else {
			r.start = (r.start + 1) % r.size
		}
	}

	return n, nil
}

// TotalBytes 返回累计写入总字节数
func (r *RingBuffer) TotalBytes() uint64 {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return r.totalBytes
}

// snapshotTailLocked 读取缓冲区末尾最多 maxBytes 字节（需持有读锁）
func (r *RingBuffer) snapshotTailLocked(maxBytes int) []byte {
	if r.length == 0 {
		return nil
	}
	take := r.length
	if maxBytes > 0 && take > maxBytes {
		take = maxBytes
	}

	offset := r.length - take
	readStart := (r.start + offset) % r.size
	result := make([]byte, take)

	if readStart+take <= r.size {
		copy(result, r.buf[readStart:readStart+take])
	} else {
		firstPart := r.size - readStart
		copy(result[:firstPart], r.buf[readStart:])
		copy(result[firstPart:], r.buf[:take-firstPart])
	}
	return result
}

// Snapshot 导出当前缓冲区中所有的历史数据副本
func (r *RingBuffer) Snapshot() []byte {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return r.snapshotTailLocked(0)
}

// ReadSince 基于客户端游标 since 进行增量读取：
// - 若 since > 0 且未超出环形缓冲覆盖范围，仅返回缺失的增量字节 (truncated=false)
// - 若 since == 0 或已超出缓冲区，返回末尾最多 maxInitialBytes 字节 (truncated=true)
func (r *RingBuffer) ReadSince(since uint64, maxInitialBytes int) (data []byte, latestSeq uint64, truncated bool) {
	r.mu.RLock()
	defer r.mu.RUnlock()

	latestSeq = r.totalBytes
	if r.length == 0 {
		return nil, latestSeq, false
	}

	// 有效增量续传
	if since > 0 && since <= latestSeq {
		delta := latestSeq - since
		if delta == 0 {
			return nil, latestSeq, false
		}
		if delta <= uint64(r.length) {
			return r.snapshotTailLocked(int(delta)), latestSeq, false
		}
	}

	// 首次连接或已过期：返回裁剪后的尾部快照，避免移动端解析海量历史卡死
	return r.snapshotTailLocked(maxInitialBytes), latestSeq, true
}

// Reset 清空缓冲区
func (r *RingBuffer) Reset() {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.start = 0
	r.length = 0
}
