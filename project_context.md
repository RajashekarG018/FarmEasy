# FarmEasy Project Context

## Project Name

FarmEasy

## Product Name

Smart Crop Disease Detection and Local Agricultural Advisory System

## Purpose

FarmEasy is a web application designed to help farmers identify crop diseases from plant images and receive practical agricultural guidance.

The system will:

- Identify the crop from an uploaded plant image.
- Detect supported diseases.
- Provide a confidence score.
- Provide early-symptom and treatment guidance.
- Recommend relevant agricultural products.
- Show local agricultural shops that may stock those products.
- Compare product prices where data is available.
- Recommend consulting a human agricultural expert when AI confidence is low.

## Target Region

The initial focus is South Karnataka.

The first supported crops and diseases will be selected based on:

- Importance to the region.
- Disease prevalence.
- Availability of reliable datasets.
- Availability of suitable pretrained models.
- Feasibility within the project timeline.

## Architecture

```text
Farmer
   |
   v
Next.js Frontend
   |
   v
Next.js API Routes
   |
   +--------------------+
   |                    |
   v                    v
Supabase           FastAPI ML Service
                       |
                       v
                   ML Models