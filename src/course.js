// The course map. Chapter structure follows DDIA 2nd edition; lessons are original.
import { simplestDb } from './lessons/simplestDb'
import { lsmTree } from './lessons/lsmTree'
import { bloomFilter } from './lessons/bloomFilter'
import { compaction } from './lessons/compaction'
import { oltpOlap } from './lessons/ch1OltpOlap'
import { derivedData } from './lessons/ch1Derived'
import { cloudVsSelf } from './lessons/ch1Cloud'
import { oneOrMany } from './lessons/ch1Distributed'
import { microLaw } from './lessons/ch1Law'
import { homeTimelines } from './lessons/ch2Timelines'
import { percentiles } from './lessons/ch2Percentiles'
import { faultTolerance } from './lessons/ch2Faults'
import { scaling } from './lessons/ch2Scaling'
import { docVsRelational } from './lessons/ch3Docs'
import { graphModels } from './lessons/ch3Graph'
import { eventSourcing } from './lessons/ch3Events'
import { declarative } from './lessons/ch3Query'
import { bTree } from './lessons/bTree'
import { storageRace } from './lessons/storageRace'
import { columnStorage } from './lessons/columnStorage'
import { vectorIndex } from './lessons/vectorIndex'
import { compatibility } from './lessons/ch5Compat'
import { binaryEncoding } from './lessons/ch5Binary'
import { writerReader } from './lessons/ch5Schemas'
import { dataflow } from './lessons/ch5Dataflow'

const ALL = [oltpOlap, derivedData, cloudVsSelf, oneOrMany, microLaw, homeTimelines, percentiles, faultTolerance, scaling, docVsRelational, graphModels, eventSourcing, declarative, simplestDb, lsmTree, bloomFilter, compaction, bTree, storageRace, columnStorage, vectorIndex, compatibility, binaryEncoding, writerReader, dataflow]
export const LESSONS = Object.fromEntries(ALL.map((l) => [l.id, l]))
export const ORDER = ALL.map((l) => l.id)

export const ARCS = [
  {
    id: 'I', name: 'Foundations', tag: 'One machine, done well',
    chapters: [
      {
        n: 1, title: 'Trade-offs in data architecture', hook: 'OLTP vs OLAP, source of truth vs copies, cloud vs self-hosted, one node vs many, microservices and the law',
        lessons: [
          { id: 'oltp-olap', num: '1.1', title: 'OLTP vs OLAP: two kinds of work' },
          { id: 'derived-data', num: '1.2', title: 'Derived data: the original and its copies' },
          { id: 'cloud-vs-self', num: '1.3', title: 'Cloud vs self-hosted: rent or own?' },
          { id: 'one-node-or-many', num: '1.4', title: 'Distributed systems: one machine or many?' },
          { id: 'microservices-law', num: '1.5', title: 'Microservices and the law: costs beyond the code' },
        ],
      },
      {
        n: 2, title: 'Nonfunctional requirements', hook: 'Fan-out, percentiles, faults vs failures, scaling up vs out',
        lessons: [
          { id: 'home-timelines', num: '2.1', title: 'Fan-out: pay when you post, or when you read?' },
          { id: 'percentiles', num: '2.2', title: 'Percentiles: the slow requests are the ones that matter' },
          { id: 'fault-tolerance', num: '2.3', title: 'Fault tolerance: break it on purpose' },
          { id: 'scaling', num: '2.4', title: 'Scalability: what happens when the load doubles?' },
        ],
      },
      {
        n: 3, title: 'Data models & query languages', hook: 'Documents vs tables, graphs, event sourcing, declarative queries',
        lessons: [
          { id: 'doc-vs-relational', num: '3.1', title: 'Documents vs tables: one recipe site, two shapes' },
          { id: 'graphs', num: '3.2', title: 'Graph models: follow the edges' },
          { id: 'event-sourcing', num: '3.3', title: 'Event sourcing: store what happened, not what is' },
          { id: 'declarative', num: '3.4', title: 'Declarative queries: say what, not how' },
        ],
      },
      {
        n: 4, title: 'Storage & retrieval', hook: 'Logs, LSM-trees, compaction, B-trees, column stores, vector indexes',
        lessons: [
          { id: 'simplest-db', num: '4.1', title: 'Logs & indexes: the simplest database' },
          { id: 'lsm-tree', num: '4.2', title: 'LSM-trees: sort, buffer, merge' },
          { id: 'bloom-filter', num: '4.3', title: 'Bloom filters: skip files you don’t need' },
          { id: 'compaction', num: '4.4', title: 'Compaction strategies: which files get merged?' },
          { id: 'b-tree', num: '4.5', title: 'B-trees: one page at a time' },
          { id: 'storage-race', num: '4.6', title: 'LSM vs B-tree: the race' },
          { id: 'column-storage', num: '4.7', title: 'Column stores: read only what you need' },
          { id: 'vector-index', num: '4.8', title: 'Vector indexes: search by meaning' },
        ],
      },
      {
        n: 5, title: 'Encoding & evolution', hook: 'JSON, Protobuf, Avro, and how schemas change without breaking things',
        lessons: [
          { id: 'compatibility', num: '5.1', title: 'Compatibility: old code meets new data' },
          { id: 'binary-encoding', num: '5.2', title: 'Binary encodings: same record, fewer bytes' },
          { id: 'writer-reader', num: '5.3', title: 'Writer\u2019s and reader\u2019s schema: two schemas, one record' },
          { id: 'dataflow', num: '5.4', title: 'Dataflow: who reads your bytes later?' },
        ],
      },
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
