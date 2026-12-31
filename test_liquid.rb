# Run from the repository root with the Liquid gem available.
require 'liquid'

module SampleMoney
  # Deterministic stand-in for the money filter provided by a Shopify theme.
  def money_with_currency(amount)
    format('%.2f COP', amount / 100.0)
  end
end

template = Liquid::Template.parse(File.read(File.join(__dir__, 'delivery-progress.liquid')),
                                  error_mode: :strict)
def render(template, subtotal, threshold = 25_000_000, currency = 'COP')
  fields = {'subtotal' => subtotal, 'threshold' => threshold,
            'currency' => currency, 'offer_currency' => 'COP'}
  template.render!(fields, filters: [SampleMoney], strict_filters: true).strip
end

below = render(template, 24_000_000)
checks = {
  'remaining amount' => below.include?('Faltan 10000.00 COP'),
  'accessible progress' => below.include?('aria-label=') && below.include?('role="status"'),
  'exact threshold' => render(template, 25_000_000).include?('Ya alcanzaste'),
  'cap at threshold' => render(template, 28_000_000).include?('value="25000000"'),
  'hide invalid threshold' => render(template, 0, 0).empty?,
  'no cross-currency offer' => render(template, 100, 200, 'USD').empty?,
  'withhold missing subtotal' => render(template, nil).empty?,
  'accept a numeric setting' => render(template, 25_000_000, '25000000').include?('Ya alcanzaste'),
  'invalid setting' => render(template, 25_000_000, 'invalid').empty?,
  'no negative subtotal' => render(template, -1).empty?
}
checks.each { |name, ok| raise "Failed #{name}" unless ok }
puts "Passed #{checks.length} Liquid checks"
