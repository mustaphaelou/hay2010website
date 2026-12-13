#!/usr/bin/env node
/**
 * Backup-watchdog configuration deadline (#120).
 *
 * The nightly watchdog used to exit 0 when R2 was not configured, so a missing
 * dump could stay invisible forever. Missing configuration is a notice only
 * until the stated deadline; on or after it, the job fails with an error
 * annotation so the missing backup reaches a human.
 *
 * The deadline is injectable with `--now YYYY-MM-DD` so the test can prove both
 * sides without waiting for the calendar.
 */
import fs from "node:fs"

const DEFAULT_DEADLINE = "2027-01-31"

function isoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null
  }
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(date.getTime()) ? null : value
}

function main(argv) {
  let now = new Date().toISOString().slice(0, 10)
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === "--now") {
      now = argv[index + 1]
      index += 1
    } else if (argv[index].startsWith("--now=")) {
      now = argv[index].slice("--now=".length)
    } else {
      console.error(`::error::unknown argument ${argv[index]}`)
      return 2
    }
  }

  const deadline = process.env.R2_CONFIG_DEADLINE?.trim() || DEFAULT_DEADLINE
  if (isoDate(now) === null || isoDate(deadline) === null) {
    console.error(
      `::error::invalid backup configuration deadline or clock (now=${now}, deadline=${deadline})`
    )
    return 2
  }

  const configured = Boolean(
    process.env.R2_ENDPOINT?.trim() &&
      process.env.BACKUP_BUCKET?.trim() &&
      process.env.AWS_ACCESS_KEY_ID?.trim() &&
      process.env.AWS_SECRET_ACCESS_KEY?.trim()
  )

  if (configured) {
    if (process.env.GITHUB_OUTPUT) {
      fs.appendFileSync(process.env.GITHUB_OUTPUT, "configured=true\n")
    }
    console.log("[backup-watchdog] configuration present; checking the newest dump")
    return 0
  }

  if (now >= deadline) {
    console.error(
      `::error::R2 backup configuration is still absent after the deadline ${deadline} (today ${now}). Set vars.R2_BACKUP_ENDPOINT, vars.R2_BACKUP_BUCKET, secrets.R2_BACKUP_READ_KEY_ID and secrets.R2_BACKUP_READ_SECRET.`
    )
    return 1
  }

  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, "configured=false\n")
  }
  console.log(
    `::notice title=Backup watchdog not configured::Configuration is absent before the ${deadline} deadline; add the R2 read token and bucket variables.`
  )
  return 0
}

process.exitCode = main(process.argv.slice(2))
