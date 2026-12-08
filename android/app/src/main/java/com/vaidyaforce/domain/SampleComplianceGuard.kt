package com.vaidyaforce.domain

data class SampleItem(
    val drugId: String,
    val drugName: String,
    val unit: String,
    val quantity: Int
)

data class SampleLimitWarning(
    val drugId: String,
    val drugName: String,
    val existingQty: Int,
    val addedQty: Int,
    val totalQty: Int
)

object SampleComplianceGuard {
    const val ANNUAL_LIMIT_PACKS = 12

    fun evaluateAnnualLimit(
        previousYearTotalByDrug: Map<String, Int>,
        proposedSamples: List<SampleItem>
    ): List<SampleLimitWarning> {
        return proposedSamples.mapNotNull { sample ->
            if (sample.quantity <= 0) return@mapNotNull null
            val existing = previousYearTotalByDrug[sample.drugId] ?: 0
            val total = existing + sample.quantity
            if (total >= ANNUAL_LIMIT_PACKS) {
                SampleLimitWarning(
                    drugId = sample.drugId,
                    drugName = sample.drugName,
                    existingQty = existing,
                    addedQty = sample.quantity,
                    totalQty = total
                )
            } else {
                null
            }
        }
    }
}
