# Four Eyes Demo Recording Guide

## Start

```sh
cd /Users/dineshkumar/Downloads/four-eyes
npm start
```

Open `http://localhost:4004/#/landing` in Google Chrome.

## Existing reusable recorder

The existing script is `scripts/record-demo.cjs`.

```sh
node scripts/record-demo.cjs
```

It records using Playwright and Google Chrome at 1920×1080. It does not create a final MP4 and it must not be used to accept real wallet signatures.

## Capture an MP4

Use macOS Screen Recording permission and the user is responsible for starting/stopping the system recorder. FFmpeg is optional:

```sh
ffmpeg -i input.webm -c:v libx264 -pix_fmt yuv420p -c:a aac artifacts/four-eyes-demo.mp4
```

## Manual wallet actions

MetaMask connection and transaction confirmation require explicit user approval. Do not automate private keys or wallet signatures.

## Test files

- `files-test/03-CC-0458.pdf`
- `files-test/16-CC-0461.pdf`

The PDF files are test inputs only. Do not transfer real assets or use fixture addresses for a real Sepolia payment.
