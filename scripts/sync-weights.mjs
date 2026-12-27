// Reads the ranking weights straight out of xai-org/x-algorithm and rewrites
// src/engine/weights.json, including the full history of every change.
//
//   npm run sync:weights                 clones the repo into a temp folder
//   npm run sync:weights -- <path>       uses a clone you already have
//
// It stops with an error when a weight the engine needs is missing, so a rename
// upstream breaks the sync job and never the score.

import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = 'https://github.com/xai-org/x-algorithm.git'
// The ranking service reads FILE. Before it was published, on 2026-09-23, the only
// public copy of the weights was home-mixer's, so the older history comes from there.
const FILE = 'vm-ranker/params.rs'
const FILE_BEFORE = 'home-mixer/params/param.rs'
const OUT = fileURLToPath(new URL('../src/engine/weights.json', import.meta.url))

/** Rust parameter name -> key used by the engine. */
const WEIGHTS = {
  FavoriteWeight: 'favorite',
  ReplyWeight: 'reply',
  RetweetWeight: 'retweet',
  QuoteWeight: 'quote',
  ShareWeight: 'share',
  ShareViaDmWeight: 'shareViaDm',
  ShareViaCopyLinkWeight: 'shareViaCopyLink',
  ClickWeight: 'click',
  PhotoExpandWeight: 'photoExpand',
  OpenLinkWeight: 'openLink',
  VideoContinuationWeight: 'videoContinuation',
  DwellWeight: 'dwell',
  ContDwellTimeWeight: 'dwellTime',
  ContClickDwellTimeWeight: 'clickDwellTime',
  FollowAuthorWeight: 'followAuthor',
  NotInterestedWeight: 'notInterested',
  MuteAuthorWeight: 'muteAuthor',
  BlockAuthorWeight: 'blockAuthor',
  ReportWeight: 'report',
  NotDwelledWeight: 'notDwelled',
}

const PARAMS = {
  OonWeightFactor: 'outOfNetworkFactor',
  BidirectionalFollowReplyWeightBoost: 'mutualReplyBoost',
  PostVideoWeight: 'postVideo',
  ExcludeIneligibleEngagementHeads: 'excludeBaitHeads',
  NegativityDemotionEnabled: 'negativityDemotion',
}

const NAMES = { ...WEIGHTS, ...PARAMS }
const PARAM = /param!\(\s*(\w+),\s*(?:f64|bool),\s*"[^"]*",\s*(-?[\d.]+|true|false)\s*,?\s*\)/g

function parse(source) {
  const found = {}
  for (const [, name, raw] of source.matchAll(PARAM)) {
    const key = NAMES[name]
    if (key) found[key] = raw === 'true' ? true : raw === 'false' ? false : Number(raw)
  }
  return found
}

const given = process.argv[2]
const dir = given ?? mkdtempSync(join(tmpdir(), 'x-algorithm-'))
const git = (...args) =>
  execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })

try {
  if (!given) {
    execFileSync('git', ['clone', '--quiet', '--bare', '--filter=blob:none', REPO, dir], { stdio: 'inherit' })
  }

  const commits = (file) => git('log', '--reverse', '--format=%H %cs', '--', file).trim().split('\n').filter(Boolean)
  const current = commits(FILE)
  if (current.length === 0) throw new Error(`${FILE} has no history. Did X move the weights?`)
  const started = current[0].split(' ')[1]
  const log = [
    ...commits(FILE_BEFORE)
      .filter((line) => line.split(' ')[1] < started)
      .map((line) => `${line} ${FILE_BEFORE}`),
    ...current.map((line) => `${line} ${FILE}`),
  ]

  const history = []
  let previous = {}
  for (const line of log) {
    const [commit, date, file] = line.split(' ')
    const found = parse(git('show', `${commit}:${file}`))
    for (const [key, to] of Object.entries(found)) {
      const from = previous[key]
      if (from !== undefined && from !== to) history.push({ date, commit: commit.slice(0, 7), key, from, to })
    }
    previous = { ...previous, ...found }
  }

  const missing = Object.values(NAMES).filter((key) => previous[key] === undefined)
  if (missing.length) throw new Error(`Missing in ${FILE}: ${missing.join(', ')}`)

  const pick = (names) => Object.fromEntries(Object.values(names).map((key) => [key, previous[key]]))
  const [commit, date] = log.at(-1).split(' ')
  const output = {
    source: { file: FILE, commit: commit.slice(0, 7), date, firstPublished: log[0].split(' ')[1] },
    weights: pick(WEIGHTS),
    params: pick(PARAMS),
    history,
  }
  writeFileSync(OUT, JSON.stringify(output, null, 2) + '\n')
  console.log(`weights.json <- ${FILE}@${output.source.commit} (${date}), ${history.length} changes on record`)
} finally {
  if (!given) rmSync(dir, { recursive: true, force: true })
}
