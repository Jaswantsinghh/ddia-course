// The course map. Chapter structure follows DDIA 2nd edition; lessons are original.
import { simplestDb } from './lessons/simplestDb'
import { lsmTree } from './lessons/lsmTree'
import { bloomFilter } from './lessons/bloomFilter'

const ALL = [simplestDb, lsmTree, bloomFilter]
export const LESSONS = Object.fromEntries(ALL.map((l) => [l.id, l]))
export const ORDER = ALL.map((l) => l.id)

export const ARCS = [
  {
    id: 'I', name: 'Foundations', tag: 'One machine, done well',
    chapters: [
      { n: 1, title: 'Trade-offs in data architecture', hook: 'OLTP vs OLAP, cloud vs self-hosted, one node vs many' },
      { n: 2, title: 'Nonfunctional requirements', hook: 'Latency percentiles, reliability, scalability, maintainability' },
      { n: 3, title: 'Data models & query languages', hook: 'Relational, document and graph models, plus how to ask them questions' },
      {
        n: 4, title: 'Storage & retrieval', hook: 'Logs, LSM-trees, B-trees, column stores, vector indexes',
        lessons: [
          { id: 'simplest-db', num: '4.1', title: 'The simplest database' },
          { id: 'lsm-tree', num: '4.2', title: 'Sorted files & the LSM-tree' },
          { id: 'bloom-filter', num: '4.3', title: 'Bloom filters: skipping files you don’t need' },
          { num: '4.4', title: 'B-trees: the page-based way' },
          { num: '4.5', title: 'The race: LSM vs B-tree' },
          { num: '4.6', title: 'Column storage for analytics' },
          { num: '4.7', title: 'Vector indexes & semantic search' },
        ],
      },
      { n: 5, title: 'Encoding & evolution', hook: 'JSON, Protobuf, Avro, and how schemas change without breaking things' },
    ],
  },
  {
    id: 'II', name: 'Distributed data', tag: 'Many machines, many failures',
    chapters: [
      { n: 6, title: 'Replication', hook: 'Leaders, followers, lag and failover' },
      { n: 7, title: 'Sharding', hook: 'Splitting data across nodes and rebalancing it' },
      { n: 8, title: 'Transactions', hook: 'ACID, isolation levels and race conditions' },
      { n: 9, title: 'The trouble with distributed systems', hook: 'Lost packets, lying clocks, paused processes' },
      { n: 10, title: 'Consistency & consensus', hook: 'Linearizability, ordering and Raft' },
    ],
  },
  {
    id: 'III', name: 'Derived data', tag: 'Systems built from systems',
    chapters: [
      { n: 11, title: 'Batch processing', hook: 'Unix pipes to dataframes on object storage' },
      { n: 12, title: 'Stream processing', hook: 'Logs as the backbone: CDC, event sourcing' },
      { n: 13, title: 'A philosophy of streaming systems', hook: 'Unbundling the database' },
    ],
  },
  {
    id: 'IV', name: 'Responsibility', tag: 'What we owe people',
    chapters: [{ n: 14, title: 'Doing the right thing', hook: 'Privacy, bias, GDPR, and the ethics of data' }],
  },
]
