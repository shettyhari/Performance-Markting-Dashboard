package com.example.data.local

import com.example.data.model.AdRowEntity
import com.example.data.model.AlertIssueEntity
import com.example.data.model.BrandEntity
import com.example.data.model.ChatMessageEntity
import com.example.data.model.CrmLeadEntity
import com.example.data.model.GuardrailActionEntity
import com.example.data.model.StatusConfigEntity
import com.example.data.model.WorkspaceEntity

object QlaritySeedData {

    val workspace = WorkspaceEntity(
        id = 1,
        name = "Growth HQ Workspace",
        currencyCode = "INR",
        currencySymbol = "₹",
        tzLabel = "IST (UTC+5:30)",
        crmName = "TeleCRM",
        planName = "Growth",
        workStartHour = 10,
        workEndHour = 21,
        slaMinutes = 15,
        darkMode = false
    )

    val brands = listOf(
        BrandEntity(name = "Brand A Realty", dealValue = 40_000.0, targetCpl = 260.0, keywordRule = "brand a|realty|villa"),
        BrandEntity(name = "Brand B Clinics", dealValue = 33_000.0, targetCpl = 290.0, keywordRule = "brand b|clinic|dental"),
        BrandEntity(name = "Brand C Academy", dealValue = 24_250.0, targetCpl = 310.0, keywordRule = "brand c|academy|course")
    )

    val statusConfigs = listOf(
        StatusConfigEntity("Won · Enrolled / Booked", kind = "qualified", countsAsSale = true),
        StatusConfigEntity("Interested", kind = "qualified", countsAsSale = false),
        StatusConfigEntity("Follow-up", kind = "followup", countsAsSale = false),
        StatusConfigEntity("Not reachable", kind = "unreachable", countsAsSale = false),
        StatusConfigEntity("Not interested", kind = "uninterested", countsAsSale = false),
        StatusConfigEntity("Junk", kind = "junk", countsAsSale = false)
    )

    /**
     * Exact internally consistent illustrative figures matching Qlarity site/mocks.js:
     * Nov 2026: Spend ₹8.40L · Leads 2,940 · QL 812 · Sales 96 · Est. Rev ₹31.4L
     * CPL ₹286 · CPQL ₹1,034 · Cost/Sale ₹8,750 · ROAS 3.74× · Lead→Sale 3.3%
     */
    val adRows: List<AdRowEntity> by lazy {
        val rows = mutableListOf<AdRowEntity>()

        // Historical monthly rows (Jun - Oct 2026) for Trend chart
        val history = listOf(
            Triple("2026-06", 610_000.0, 2110.0),
            Triple("2026-07", 660_000.0, 2290.0),
            Triple("2026-08", 700_000.0, 2460.0),
            Triple("2026-09", 750_000.0, 2620.0),
            Triple("2026-10", 800_000.0, 2720.0)
        )
        history.forEach { (month, spend, leads) ->
            val metaSpend = spend * 0.61
            val googleSpend = spend - metaSpend
            val metaLeads = (leads * 0.70).toInt().toDouble()
            val googleLeads = leads - metaLeads
            rows += AdRowEntity(
                channel = "Meta Ads",
                accountName = "Meta · Brand A Main",
                campaign = "Lead Gen · Brand A",
                adset = "Broad · Lookalike 2%",
                ad = "Villa Walkthrough Reel",
                monthKey = month,
                day = "$month-15",
                spend = metaSpend,
                results = metaLeads,
                resultIndicator = "actions:leadgen_grouped",
                impressions = (metaSpend * 2.8).toLong(),
                clicks = (metaLeads * 13.0).toLong(),
                brand = "Brand A Realty"
            )
            rows += AdRowEntity(
                channel = "Google Ads",
                accountName = "Google · Search HQ",
                campaign = "Search · Brand terms",
                adset = "Exact Brand Terms",
                ad = "RSA · Book Site Visit",
                monthKey = month,
                day = "$month-15",
                spend = googleSpend,
                results = googleLeads,
                resultIndicator = "actions:lead",
                impressions = (googleSpend * 1.1).toLong(),
                clicks = (googleLeads * 7.8).toLong(),
                brand = "Brand B Clinics"
            )
        }

        // Nov 2026 detailed rows (Sum: Spend ₹8,40,000 | Leads 2,940 | Meta ₹5.10L/2,050 | Google ₹3.30L/890)
        rows += AdRowEntity(
            channel = "Meta Ads",
            accountName = "Meta · Brand A Main",
            campaign = "Lead Gen · Brand A",
            adset = "Lookalike 1-3% · Luxury",
            ad = "Villa Walkthrough Reel v3",
            monthKey = "2026-11",
            day = "2026-11-28",
            spend = 150_000.0,
            results = 640.0,
            resultIndicator = "actions:leadgen_grouped",
            purchases = 0.0,
            purchaseValue = 0.0,
            impressions = 420_000,
            clicks = 8_150,
            brand = "Brand A Realty"
        )
        rows += AdRowEntity(
            channel = "Meta Ads",
            accountName = "Meta · Brand A Main",
            campaign = "Lead Gen · Brand A",
            adset = "Interest · Property Investors",
            ad = "Floorplan Carousel Static",
            monthKey = "2026-11",
            day = "2026-11-26",
            spend = 90_000.0,
            results = 380.0,
            resultIndicator = "actions:leadgen_grouped",
            purchases = 0.0,
            purchaseValue = 0.0,
            impressions = 265_000,
            clicks = 4_890,
            brand = "Brand A Realty"
        )
        rows += AdRowEntity(
            channel = "Google Ads",
            accountName = "Google · Search HQ",
            campaign = "Search · Brand terms",
            adset = "Exact Match · Brand A",
            ad = "RSA · Official Brochure",
            monthKey = "2026-11",
            day = "2026-11-29",
            spend = 100_000.0,
            results = 120.0,
            resultIndicator = "actions:lead",
            purchases = 0.0,
            purchaseValue = 0.0,
            impressions = 47_500,
            clicks = 3_226,
            brand = "Brand A Realty"
        )
        rows += AdRowEntity(
            channel = "Meta Ads",
            accountName = "Meta · Brand B Clinics",
            campaign = "Retargeting · Brand B",
            adset = "IG Engagers · 30 Days",
            ad = "Doctor Testimonial Video",
            monthKey = "2026-11",
            day = "2026-11-27",
            spend = 110_000.0,
            results = 420.0,
            resultIndicator = "actions:messaging_conversation_started",
            purchases = 0.0,
            purchaseValue = 0.0,
            impressions = 298_000,
            clicks = 7_746,
            brand = "Brand B Clinics"
        )
        rows += AdRowEntity(
            channel = "Google Ads",
            accountName = "Google · Clinics Search",
            campaign = "Search · Clinics Near Me",
            adset = "Phrase · Dental & Skin",
            ad = "RSA · Instant Consultation",
            monthKey = "2026-11",
            day = "2026-11-28",
            spend = 150_000.0,
            results = 630.0,
            resultIndicator = "actions:lead",
            purchases = 0.0,
            purchaseValue = 0.0,
            impressions = 96_000,
            clicks = 6_450,
            brand = "Brand B Clinics"
        )
        rows += AdRowEntity(
            channel = "Meta Ads",
            accountName = "Meta · Brand C Growth",
            campaign = "Video · Brand C",
            adset = "Broad · Working Professionals",
            ad = "Alumni Story Reel (Fatiguing)",
            monthKey = "2026-11",
            day = "2026-11-25",
            spend = 160_000.0,
            results = 610.0,
            resultIndicator = "actions:leadgen_grouped",
            purchases = 12.0,
            purchaseValue = 285_000.0,
            impressions = 1_484_000,
            clicks = 16_326,
            brand = "Brand C Academy"
        )
        rows += AdRowEntity(
            channel = "Google Ads",
            accountName = "Google · Academy PMax",
            campaign = "Performance Max",
            adset = "All Assets · India",
            ad = "PMax · Cohort Intake Q1",
            monthKey = "2026-11",
            day = "2026-11-29",
            spend = 80_000.0,
            results = 140.0,
            resultIndicator = "actions:lead",
            purchases = 0.0,
            purchaseValue = 0.0,
            impressions = 630_000,
            clicks = 7_555,
            brand = "Brand C Academy"
        )
        rows
    }

    /**
     * Generates the exact 2,940 Nov 2026 CRM leads (+ historical monthly summaries) so every KPI
     * recalculates live from real Room rows with zero fake multipliers.
     *
     * Nov 2026 breakdown (exact match to site/mocks.js):
     * - Brand A Realty: 1,140 leads | 352 QL (incl. 36 Won) | Meta 1,020 (260 QL) + Google 120 (92 QL)
     * - Brand B Clinics: 1,050 leads | 268 QL (incl. 28 Won) | Meta 420 (118 QL) + Google 630 (150 QL)
     * - Brand C Academy: 750 leads | 192 QL (incl. 32 Won) | Meta 610 (142 QL) + Google 140 (50 QL)
     * Status distribution: Won 96, Interested 716 (Total QL = 812), Follow-up 760,
     *                      Not reachable 640, Not interested 632, Junk 96 (Total = 2,940)
     */
    val crmLeads: List<CrmLeadEntity> by lazy {
        val list = ArrayList<CrmLeadEntity>(3000)
        val firstNames = listOf(
            "Aarav", "Ananya", "Rohan", "Priya", "Vikram", "Neha", "Karthik", "Sneha",
            "Siddharth", "Divya", "Arjun", "Meera", "Rahul", "Kavya", "Aditya", "Pooja",
            "Nikhil", "Riya", "Suresh", "Isha", "Varun", "Tanvi", "Harsh", "Shreya"
        )
        val lastNames = listOf(
            "Sharma", "Patel", "Reddy", "Nair", "Mehta", "Gupta", "Iyer", "Verma",
            "Kulkarni", "Joshi", "Rao", "Kapoor", "Malhotra", "Desai", "Bhat", "Singh"
        )
        val owners = listOf("Kiran Rao", "Deepak Nair", "Swati Jain", "Manoj Kulkarni", "Nisha Verma")
        val managers = listOf("Amit Shah", "Ritika Menon")

        var seq = 1
        fun addBatch(
            monthKey: String,
            brand: String,
            channel: String,
            campaign: String,
            total: Int,
            wonCount: Int,
            interestedCount: Int,
            followUpCount: Int,
            unreachableCount: Int,
            uninterestedCount: Int,
            junkCount: Int
        ) {
            var idx = 0
            fun emit(count: Int, status: String) {
                repeat(count) {
                    val dayNum = (idx % 29) + 1
                    val day = "$monthKey-${dayNum.toString().padStart(2, '0')}"
                    val name = "${firstNames[(seq + idx) % firstNames.size]} ${lastNames[(seq * 3 + idx) % lastNames.size]}"
                    val owner = owners[(seq + idx) % owners.size]
                    val manager = managers[(seq + idx) % managers.size]
                    val firstCall = when {
                        status == "Not reachable" -> 28.0 + (idx % 45)
                        status == "Junk" -> 42.0 + (idx % 60)
                        idx % 12 == 0 -> null // uncalled SLA visibility
                        else -> 6.0 + (idx % 22)
                    }
                    val touches = when {
                        idx % 11 == 0 -> "ChatGPT|$channel"
                        idx % 13 == 0 -> "Perplexity|Organic search|$channel"
                        idx % 9 == 0 -> "WhatsApp|$channel"
                        idx % 7 == 0 -> "Google Ads|Meta Ads"
                        idx % 5 == 0 -> "Organic search|$channel"
                        else -> channel
                    }
                    list += CrmLeadEntity(
                        leadId = "LD-${seq.toString().padStart(5, '0')}",
                        leadName = name,
                        createdOn = day,
                        monthKey = monthKey,
                        leadSource = if (channel == "Meta Ads") "Facebook Lead Form" else "Google Search Form",
                        channel = channel,
                        campaign = campaign,
                        status = status,
                        brand = brand,
                        owner = owner,
                        manager = manager,
                        firstCallMinutes = firstCall,
                        isRepeat = false,
                        touchesCsv = touches
                    )
                    seq++
                    idx++
                }
            }
            emit(wonCount, "Won · Enrolled / Booked")
            emit(interestedCount, "Interested")
            emit(followUpCount, "Follow-up")
            emit(unreachableCount, "Not reachable")
            emit(uninterestedCount, "Not interested")
            emit(junkCount, "Junk")
        }

        // Brand A Realty: 1,140 (Meta 1,020, Google 120) | QL = 352 (Won 36 + Interested 316)
        addBatch(
            "2026-11", "Brand A Realty", "Meta Ads", "Lead Gen · Brand A",
            total = 1020, wonCount = 24, interestedCount = 236,
            followUpCount = 290, unreachableCount = 230, uninterestedCount = 210, junkCount = 30
        )
        addBatch(
            "2026-11", "Brand A Realty", "Google Ads", "Search · Brand terms",
            total = 120, wonCount = 12, interestedCount = 80,
            followUpCount = 10, unreachableCount = 8, uninterestedCount = 8, junkCount = 2
        )

        // Brand B Clinics: 1,050 (Meta 420, Google 630) | QL = 268 (Won 28 + Interested 240)
        addBatch(
            "2026-11", "Brand B Clinics", "Meta Ads", "Retargeting · Brand B",
            total = 420, wonCount = 12, interestedCount = 106,
            followUpCount = 110, unreachableCount = 92, uninterestedCount = 88, junkCount = 12
        )
        addBatch(
            "2026-11", "Brand B Clinics", "Google Ads", "Search · Clinics Near Me",
            total = 630, wonCount = 16, interestedCount = 134,
            followUpCount = 175, unreachableCount = 140, uninterestedCount = 145, junkCount = 20
        )

        // Brand C Academy: 750 (Meta 610, Google 140) | QL = 192 (Won 32 + Interested 160)
        addBatch(
            "2026-11", "Brand C Academy", "Meta Ads", "Video · Brand C",
            total = 610, wonCount = 20, interestedCount = 122,
            followUpCount = 145, unreachableCount = 145, uninterestedCount = 152, junkCount = 26
        )
        addBatch(
            "2026-11", "Brand C Academy", "Google Ads", "Performance Max",
            total = 140, wonCount = 12, interestedCount = 38,
            followUpCount = 30, unreachableCount = 25, uninterestedCount = 29, junkCount = 6
        )

        // Sanity: add 14 repeat leads (correctly excluded from CRM lead count per agreed definition)
        repeat(14) { i ->
            list += CrmLeadEntity(
                leadId = "LD-DUP-${(i + 1).toString().padStart(2, '0')}",
                leadName = "Repeat Lead ${i + 1}",
                createdOn = "2026-11-${((i % 20) + 5).toString().padStart(2, '0')}",
                monthKey = "2026-11",
                leadSource = "Facebook Lead Form",
                channel = "Meta Ads",
                campaign = "Lead Gen · Brand A",
                status = "Follow-up",
                brand = "Brand A Realty",
                owner = owners[i % owners.size],
                manager = managers[0],
                firstCallMinutes = 11.0,
                isRepeat = true,
                touchesCsv = "Meta Ads"
            )
        }

        list
    }

    val alerts = listOf(
        AlertIssueEntity(
            key = "cpql_pmax_nov",
            kind = "CPQL Spike",
            severity = "critical",
            status = "open",
            brand = "Brand C Academy",
            account = "Google · Academy PMax",
            campaign = "Performance Max",
            title = "CPQL 55% above blended average",
            detail = "Performance Max spend ₹80,000 yielded 50 qualified leads (CPQL ₹1,600) with 1.2% CTR. Consider excluding low-intent placements.",
            detectedAt = "2026-11-29 14:20"
        ),
        AlertIssueEntity(
            key = "fatigue_brand_c",
            kind = "Creative Fatigue",
            severity = "high",
            status = "open",
            brand = "Brand C Academy",
            account = "Meta · Brand C Growth",
            campaign = "Video · Brand C",
            title = "CTR dropped to 1.1% on Alumni Story Reel",
            detail = "CTR fell 32% vs 7-day baseline while CPC rose to ₹9.80. Rotate fresh creative variations.",
            detectedAt = "2026-11-29 09:45"
        ),
        AlertIssueEntity(
            key = "sla_breach_morning",
            kind = "Speed-to-Lead SLA",
            severity = "high",
            status = "open",
            brand = "Brand A Realty",
            account = "TeleCRM",
            campaign = "Lead Gen · Brand A",
            title = "Median first call above 15 min SLA window",
            detail = "Multiple evening leads waited >25 min for first contact during working hours (10:00–21:00).",
            detectedAt = "2026-11-28 19:10"
        ),
        AlertIssueEntity(
            key = "cpl_drop_brand_a",
            kind = "Opportunity",
            severity = "medium",
            status = "acknowledged",
            brand = "Brand A Realty",
            account = "Meta · Brand A Main",
            campaign = "Lead Gen · Brand A",
            title = "CPL improved 10% below ₹260 target",
            detail = "Brand A Realty Meta CPL is ₹235 with strong QL rate. Eligible for a +15–20% budget step-up.",
            detectedAt = "2026-11-27 16:30",
            note = "Reviewing budget cap with client lead."
        )
    )

    val guardrails = listOf(
        GuardrailActionEntity(
            id = "gr_1",
            title = "Pause low-CTR PMax asset group",
            category = "Efficiency",
            severity = "high",
            brand = "Brand C Academy",
            campaign = "Performance Max",
            impactNote = "Could save ~₹24,000/mo at ₹1,600 CPQL"
        ),
        GuardrailActionEntity(
            id = "gr_2",
            title = "Swap Alumni Story Reel creative",
            category = "Creative",
            severity = "high",
            brand = "Brand C Academy",
            campaign = "Video · Brand C",
            impactNote = "Refresh ad frequency to lift CTR from 1.1% → 1.8%"
        ),
        GuardrailActionEntity(
            id = "gr_3",
            title = "Scale Lookalike 1-3% ad set by +18%",
            category = "Scale",
            severity = "medium",
            brand = "Brand A Realty",
            campaign = "Lead Gen · Brand A",
            impactNote = "Est. +110 leads at ₹235 CPL without resetting learning"
        ),
        GuardrailActionEntity(
            id = "gr_4",
            title = "Tighten callback routing under 15 min",
            category = "Sales Ops",
            severity = "medium",
            brand = "Brand B Clinics",
            campaign = "Search · Clinics Near Me",
            impactNote = "Protect contact rate on high-intent Google search leads"
        ),
        GuardrailActionEntity(
            id = "gr_5",
            title = "Verify UTM tags on WhatsApp bio link",
            category = "Hygiene",
            severity = "low",
            brand = "Brand A Realty",
            campaign = "Organic / Direct",
            impactNote = "Reduces 'Unknown source' attribution bucket"
        )
    )

    val initialMessages = listOf(
        ChatMessageEntity(
            isUser = false,
            text = "Welcome to **Ask Qlarity**. Powered by Gemini AI and grounded in your live workspace metrics, I can analyze spend, CPL, CPQL, sales, ROAS, channel splits, and campaigns that need attention.",
            lookedUp = "Workspace ready · 1 – 30 Nov 2026",
            isSample = false
        )
    )
}
